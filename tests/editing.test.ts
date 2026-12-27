// Editing helpers and the collapse finder, without a browser. Run: npm test
import assert from 'node:assert/strict';
import test from 'node:test';
import { WALL, ghosts, place, removePiece, spotFor, type Aim, type Brush, type Tool } from '../src/game/editing.ts';
import { indexOf, newRecording } from '../src/game/recording.ts';
import { findCollapse, shotAt } from '../src/game/view/cinema.ts';
import { KINDS, type Blueprint, type Scenario, type V3 } from '../src/sim/model.ts';
import { SCENARIOS } from './yards.ts';
import { QP, QQ, QS, STRIDE, tickOf } from '../src/sim/tune.ts';

const s: Scenario = { ...SCENARIOS.sandbox, allowed: KINDS, units: ['archer', 'guard', 'mason'], terrain: [], moats: [{ x0: -4, x1: 4, z0: 4, z1: 6 }], build: { x0: -8, x1: 8, z0: -6, z1: 8 } };
const empty: Blueprint = { version: 2, scenario: 'sandbox', scenarioVersion: 1, seed: 1, pieces: [], fastenings: [], units: [], rubble: [] };
const brush = (tool: Tool): Brush => ({ tool, yaw: 0, roll: null, lift: 0, fastenWith: 'rope' }), up: V3 = [0, 1, 0], aim = (x: number, y: number, z: number, n = up, id: string | null = null): Aim => ({ x, y, z, n, id });
const put = (bp: Blueprint, tool: Tool, a: Aim, b = a) => { const k = brush(tool), g = ghosts(k, spotFor(k, a, bp, s), spotFor(k, b, bp, s), bp, s); assert.deepEqual(g.map(x => x.error).filter(Boolean), [], tool); return place(g, s)(bp); };

test('a brace leans on a wall and is tied to it', () => {
  let bp = put(empty, 'stone', aim(-1, 0, 0), aim(1, 0, 0)); for (let i = 0; i < 3; i++) bp = put(bp, 'stone', aim(-1, 0.5, 0), aim(1, 0.5, 0)); const wall = bp.pieces.find(p => p.y > 0.7 && Math.abs(p.x) < 0.5)!;
  bp = put(bp, 'brace', aim(wall.x, wall.y, wall.z + 0.25, [0, 0, 1], wall.id)); const b = bp.pieces.at(-1)!; assert.equal(b.kind, 'brace'); assert(b.z > 0.5 && b.z < 2, `stands in front, ${b.z}`); assert(bp.fastenings.some(f => f.a === b.id || f.b === b.id));
});
test('a stone set on another of its kind goes square on top, wherever the pointer is', () => {
  for (const kind of ['stone', 'block'] as const) for (const yaw of [0, 90]) {
    const k = { ...brush(kind), yaw }, end = yaw ? aim(0, 0, 2) : aim(2, 0, 0), row = ghosts(k, spotFor(k, aim(0, 0, 0), empty, s), spotFor(k, end, empty, s), empty, s), bp = place(row, s)(empty), top = bp.pieces[0].y * 2; assert(bp.pieces.length > 1);
    for (let t = -0.3; t < 2; t += 0.05) { const a = yaw ? aim(0.1, top, t) : aim(t, top, 0.1), at = spotFor(k, a, bp, s); assert(bp.pieces.some(p => Math.abs(p.x - at.x) < 0.02 && Math.abs(p.z - at.z) < 0.02), `${kind} ${yaw} at ${t.toFixed(2)}: ${at.x}, ${at.z}`); }
  }
});
test('a whole wall set on another stands square on it, whatever its width', () => {
  const on = (wide: number, yaw: number) => ({ ...brush('stone'), yaw, wall: { ...WALL, wide, high: 2 } });
  for (const yaw of [0, 90]) { const base = on(4, yaw), at = spotFor(base, aim(0, 0, 0), empty, s), bp = place(ghosts(base, at, at, empty, s), s)(empty);
    for (const wide of [2, 3, 4]) for (let t = -1.4; t < 1.4; t += 0.2) {
      const k = on(wide, yaw), to = spotFor(k, yaw ? aim(0, 1, t) : aim(t, 1, 0), bp, s), g = ghosts(k, to, to, bp, s).map(x => x.piece!).filter(p => p.y > 1);
      for (const p of g) assert(bp.pieces.some(q => Math.abs(q.x - p.x) < 0.05 && Math.abs(q.z - p.z) < 0.05) || bp.pieces.every(q => Math.hypot(q.x - p.x, q.z - p.z) > 0.85), `${wide} wide, yaw ${yaw}, at ${t.toFixed(1)}: ${p.x}, ${p.z}`);
      if (wide === 4 && Math.abs(t) < 0.7) assert(g.length === 8, 'it rests on the wall');
    } }
});
test('an arch comes as seven stones and a drawbridge finds the moat', () => { assert.equal(put(empty, 'arch', aim(0, 0, 0)).pieces.length, 7); const b = put(empty, 'bridge', aim(0.4, 0, 4.4)).pieces[0]; assert.equal(b.z, 5); });
test('an archer drops to the ground when the deck goes', () => { let bp = put(empty, 'block', aim(0, 0, 0)); const top = bp.pieces[0].y * 2; bp = put(bp, 'archer', aim(0, top, 0)); assert(bp.units![0].y > 0.5); bp = removePiece(bp.pieces[0].id, s)(bp); assert(bp.units![0].y < 0.05); });
test('the film finds the busiest moment and stays finite', () => {
  const r = newRecording(1, empty, s); r.bodies = [{ slot: 0, id: 'post-1', parent: null, kind: 'log', dims: [0.2, 2.4, 0.2], born: 0, died: Infinity, frame: false, cut: [false, false] }]; const xf = new Int16Array(STRIDE); xf[1] = 1.2 * QP; xf[6] = QQ; xf[9] = QS; for (let t = 0; t <= 1800; t += 3) r.frames.push({ tick: t, n: 1, xf });
  const ev = (t: number, p: V3) => r.events.push({ tick: tickOf(t), type: 'split', id: 'post-1', contacts: [], observed: '', pos: p }); ev(4, [5, 1, 5]); for (let i = 0; i < 6; i++) ev(15 + i * 0.2, [-3, 1, 2]);
  const c = findCollapse(r); assert(c.big && c.fromTick < tickOf(15) && c.toTick > tickOf(16)); assert.deepEqual(c.focus, [-3, 1, 2]); let was: V3 | null = null; const out = { eye: [0, 0, 0] as V3, look: [0, 0, 0] as V3, fov: 0 };
  for (let t = c.fromTick; t <= c.toTick; t++) { shotAt(c, t, false, out); assert(out.eye.every(Number.isFinite)); if (was) assert(Math.hypot(...out.eye.map((v, i) => v - was![i])) < 0.4, 'no jumps'); was = [...out.eye]; }
});
test('an engine turns to its target and back through time', () => {
  const r = newRecording(2, empty, s), aim = (tick: number, target: V3) => ({ tick, id: 'catapult-1', fireAt: tick + 60, from: [0, 1, 10] as V3, target, flight: 1, side: 'raid' as const }); r.aims = [aim(100, [10, 0, 10]), aim(400, [-10, 0, 0])];
  const ix = indexOf(r), at = (t: number) => ix.turn('catapult-1', t, 0, 10, Math.PI); assert.equal(at(50), 0); assert(Math.abs(Math.abs(at(200)) - Math.PI / 2) < 1e-6); assert(Math.abs(at(500) - Math.PI / 4) < 1e-6); assert(Math.abs(at(120)) < Math.PI / 2); assert.equal(ix.turn('ram-1', 200, 0, 0, 0), 0);
});

test('lowering a post below the deck puts it under, on the ground', () => {
  const deck = { id: 'plank-1', kind: 'plank' as const, x: 0, z: 0, yaw: 0, y: 2.5 }, bp = { ...empty, pieces: [deck] }, at = { x: 0, z: 0, yaw: 0, roll: 0 };
  const onTop = ghosts(brush('post'), at, at, bp, s)[0]!.piece, under = ghosts({ ...brush('post'), lift: -1 }, at, at, bp, s)[0]!.piece;
  assert.ok(onTop!.y > deck.y, 'by default it stands on the deck');
  assert.ok(under!.y < deck.y, 'lowered, it goes under the deck');
});

test('stairs fit the wall they are aimed at, or take the steps that were set', () => {
  const wall = (h: number) => ({ ...empty, pieces: [{ id: 'block-1', kind: 'block' as const, x: 0, z: 0, yaw: 0, y: h - 0.35 }] });
  const stairs = (bp: Blueprint, steps = 0) => { const b = { ...brush('stairs'), wall: { ...WALL, steps } }, a = aim(0, 0.2, 0.35, [0, 0, 1], 'block-1'), at = spotFor(b, a, bp, s); return ghosts(b, at, at, bp, s)[0]!.piece!; };
  assert.equal(stairs(wall(1.2)).rise, 3, 'a 1.2 m wall takes 3 steps');
  assert.equal(stairs(wall(3.6)).rise, 9, 'a 3.6 m wall takes 9');
  assert.equal(stairs(wall(2.4)).rise, undefined, 'a standard flight needs no count');
  assert.equal(stairs(wall(1.2), 8).rise, 8, 'a count that was set wins');
});
