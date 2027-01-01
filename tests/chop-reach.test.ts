// Whoever chops a way in works on what is in front of him, not on what has rolled off or on what is over his head.
import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER, D, yard, Simulation } from './people.lab.ts';
import { chopTime } from '../src/sim/raiders.ts';
import type { Piece } from '../src/sim/model.ts';

const field = (half: number) => ({ yard: { x0: -half, x1: half, z0: -9, z1: 9 }, build: { x0: -half + .1, x1: half - .1, z0: -6, z1: 3 }, terrain: [], duration: 200 });
/** A row of posts from bank to bank, so that there is no way in but through them. */
const stage = (n: number, add: Partial<Piece>[] = []) => {
  const bp = D('timber', Array.from({ length: n }, (_, i): ['post', number, number] => ['post', (i - (n - 1) / 2) * .77, 0]));
  for (const [i, p] of add.entries()) bp.pieces.push({ id: `${p.kind}-${90 + i}`, yaw: 0, ...p } as Piece);
  const s = new Simulation(RAPIER, bp, yard([], field(n * .385))); for (let i = 0; i < 95; i++) s.step(); s.drain(); return s;
};

test('an orc does not wait beside a half chopped timber that has rolled away', () => {
  const s = stage(13, Array.from({ length: 13 }, (_, i) => ({ kind: 'post', x: (i - 6) * .77, y: 1.2, z: -2 })));
  try {
    const u = s.units.recruit('orc', .4, 4); let n = 0;
    const on = () => u.mem.job === 'chop' ? s.body(u.mem.piece as string) : undefined;
    while (n++ < 1500 && !((on()?.wear ?? 0) > .4)) s.step();
    const b = on(); assert.ok(b && b.wear > .4, `never got to chop: ${u.reason}`);
    for (const l of s.links.filter(l => l.a === b || l.b === b)) s.release(l, null, 0);
    b.rb.setTranslation({ x: b.rb.translation().x, y: 1.25, z: -5 }, true);
    for (n = 0; n < 180 && u.mem.piece === b.id && u.mem.job === 'chop'; n++) s.step();
    assert.ok(n < 180, `still at ${b.id}, which is gone: ${u.reason}`);
    for (n = 0; n < 900 && !((on()?.wear ?? 0) > 0 && on() !== b); n++) s.step();
    assert.ok(on() && on() !== b, `never went on to the next: ${u.reason}`);
  } finally { s.free(); }
});

test('an orc under a platform chops from the ground and is not sent to a place on top of it', () => {
  const s = stage(5, [
    { kind: 'plank', x: 0, y: 2.47, z: -.11, cut: [3.75, .14, .9] },
    { kind: 'beam', x: 0, y: 1.4, z: -.36, cut: [3.75, .3, .3] },
    ...[-1.54, -.77, 0, .77, 1.54].map((x): Partial<Piece> => ({ kind: 'merlon', x, y: 3.1, z: .38 })),
  ]);
  try {
    // more of them than have room side by side in front of the posts
    for (const z of [2.5, 3.6, 4.7]) for (const x of [-1.2, 0, 1.2]) s.units.recruit('orc', x, z).size = 0;
    let sent = 0;
    for (let i = 0; i < 900; i++) {
      s.step();
      for (const u of s.units.list) if (u.type === 'orc' && u.mem.job === 'chop' && u.goal && u.mem.chose === s.tick) {
        sent++; const h = s.nav.height[s.nav.cell(u.goal.x, u.goal.z)];
        assert.ok(h < s.units.feet(u) + 1, `${u.id} is sent ${h.toFixed(2)} m up to get at ${u.mem.piece}`);
      }
    }
    assert.ok(sent > 3);
  } finally { s.free(); }
});

test('axeman cuts scale with log area, including exact final hits', () => {
  for (const [cm, expected] of [[10, 1], [20, 2], [30, 4], [40, 7], [60, 15], [100, 42]]) {
    const bp = D('timber', [['post', 0, 0]]);
    const p = bp.pieces[0], diameter = cm / 100;
    p.cut = [diameter, 2.4, diameter];
    p.y = 1.2;
    const s = new Simulation(RAPIER, bp, yard([]));
    try {
      const u = s.units.recruit('axeman', 0, 1), b = s.body(p.id)!;
      const damage = .9 * s.T.chopRate / chopTime(b, 0);
      for (let hit = 1; hit <= expected; hit++) {
        assert.equal(s.damage(b, damage, u.id, 'Chopped', [0, .3, diameter / 2]), hit === expected, cm + ' cm, hit ' + hit);
        if (hit < expected) assert.ok(Math.abs(chopTime(b) - (6 * (cm / 40) ** 2 - hit * .9)) < 1e-10);
      }
    } finally { s.free(); }
  }
});
