// The stairs, gate arches and crags of the ready-made maps are drawn apart from what the battle bumps into. These keep the two together.
import assert from 'node:assert/strict';
import test from 'node:test';
import { CastleView, archStones, stairStones } from '../src/game/view/castle.ts';
import { cragFront, crags } from '../src/game/view/crags.ts';
import { FORTS } from '../src/sim/challenges/castles.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { GROUNDS } from '../src/sim/survivalMaps.ts';
import { LONG_GROUNDS } from '../src/sim/longMaps.ts';
import { LONG } from '../src/sim/village.ts';
import { bays } from '../src/sim/masonry.ts';
import type { SimEvent } from '../src/sim/tune.ts';

for (const [id, s] of Object.entries(FORTS)) {
  test(`${id}: every step is a level tread at the height people walk on, with stone below it down to the ground`, () => {
    const flights = bays(s).filter(b => b.kind === 'step'); assert.ok(flights.length);
    for (const b of flights) {
      const cut = stairStones(b.boxes), volume = cut.reduce((n, o) => n + o.dims[0] * o.dims[1] * o.dims[2], 0), solid = b.boxes.reduce((n, t) => n + 8 * t.h[0] * t.h[1] * t.h[2], 0);
      assert.ok(volume > solid * 0.999 && volume < solid * 1.06, `${volume} of ${solid}`);
      for (const t of b.boxes) {
        const over = cut.filter(o => Math.abs(o.c[0] - t.c[0]) < o.dims[0] / 2 + 1e-6 && Math.abs(o.c[2] - t.c[2]) < o.dims[2] / 2 + 1e-6);
        assert.ok(Math.abs(Math.max(...over.map(o => o.c[1] + o.dims[1] / 2)) - t.c[1] - t.h[1]) < 1e-6);
        assert.ok(over.every(o => o.dims.every(d => d > 0.05 && d < 2)), 'no stone is stretched');
      }
    }
  });
  test(`${id}: the gate arch leaves the gateway clear and fills the wall above it`, () => {
    const arch = bays(s).find(b => b.kind === 'arch')!, [t] = arch.boxes, crown = t.c[1] - t.h[1];
    for (const o of archStones(t)) {
      const reach = Math.abs(Math.sin(o.roll)) * o.dims[0] / 2 + Math.cos(o.roll) * o.dims[1] / 2;
      if (Math.abs(o.c[0] - t.c[0]) < 1) assert.ok(o.c[1] - reach > crown - 0.45, 'nothing hangs into the middle of the gateway');
      assert.ok(o.c[1] - reach > 2.4 && o.c[1] + reach < t.c[1] + t.h[1] + 0.7);
    }
  });
  test(`${id}: stairs and arch disappear when they fall, and come back on a rewind`, () => {
    const view = new CastleView(s, true), whole = view['trim'].n;
    for (const kind of ['step', 'arch']) {
      const b = bays(s).find(o => o.kind === kind)!, n = kind === 'step' ? stairStones(b.boxes).length : archStones(b.boxes[0]).length;
      const at = (tick: number, height: number, wear: number) => ({ tick, type: 'fracture', id: b.id, pos: b.boxes[0].c, masonry: { index: b.index, height, wear } }) as unknown as SimEvent;
      const events = [at(5, b.crown, 0.5), at(9, b.base, 0)];
      view.update(events, 6); assert.equal(view['trim'].n, whole, 'a cracked one still stands');
      view.update(events, 10); assert.equal(view['trim'].n, whole - n);
      view.update(events, 0); assert.equal(view['trim'].n, whole);
    }
    view.dispose();
  });
}

test('crags keep a level top and fill the rock people bump into without standing out past it', () => {
  for (const land of [...[...Object.values(SCENARIOS), ...Object.values(FORTS), LONG].map(s => s.terrain), ...[...GROUNDS, ...LONG_GROUNDS].map(g => g.terrain())]) for (const t of land.filter(b => !b.as && b.h[1] >= 0.5)) {
    const g = crags([t]), p = g.attributes.position, [a, b, d] = t.h, top = t.c[1] + b;
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i) - t.c[0]) / a, y = p.getY(i), z = Math.abs(p.getZ(i) - t.c[2]) / d;
      assert.ok(Number.isFinite(x + y + z) && y <= top + 1e-4);
      if (x < 0.99 && z < 0.7 && y > top - 1e-4) assert.ok(Math.abs(y - top) < 1e-4);
      assert.ok(Math.max((x - 1) * a, (z - 1) * d) < 0.01, 'nothing built against it ends up inside the picture of it');
    }
    const gap = t.c[2] + d - cragFront(t)(t.c[0], t.c[1]); assert.ok(gap < 0.4, `a wall that ends here still meets rock: ${gap}`);
    g.dispose();
  }
});
