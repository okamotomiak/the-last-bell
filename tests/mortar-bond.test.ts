import assert from 'node:assert/strict';
import test from 'node:test';
import { run } from './lab.ts';
import { bench, blank } from '../src/game/designer.ts';
import { archAlone, WALL } from '../src/game/editing.ts';
import { HZ, tickOf } from '../src/sim/tune.ts';

test('mortar carries compression and short tugs, but an equal sustained pull can open the bed', () => {
  const column = blank();
  column.pieces = [
    { id: 'stone-1', kind: 'stone', x: 0, y: .75, z: 0, yaw: 0, cut: [.5, 1.5, .5] },
    { id: 'stone-2', kind: 'stone', x: 0, y: 1.75, z: 0, yaw: 0, cut: [.5, .5, .5] },
  ];
  column.fastenings = [
    { id: 'foot', kind: 'mortar', a: 'stone-1', b: 'ground' },
    { id: 'bed', kind: 'mortar', a: 'stone-2', b: 'stone-1' },
  ];
  const start = tickOf(1);
  function release(force: number, duration = 4 * HZ, fastenStrength = 1) {
    const { sim, events } = run(column, { ...bench, duration: 6 }, { tune: { fastenStrength } }, s => {
      const top = s.body('stone-2');
      if (!top || top.gone) return;
      if (s.tick === start) top.rb.addForce({ x: 0, y: force, z: 0 }, true);
      if (s.tick === start + duration) top.rb.resetForces(true);
    }, 5);
    sim.free();
    return events.find(e => e.type === 'release' && e.tie === 'bed');
  }
  assert.equal(release(-40000), undefined);
  assert.equal(release(40000, 6), undefined);
  assert.equal(release(40000, 4 * HZ, 2), undefined);
  const crack = release(40000);
  assert.ok(crack && crack.tick > start + HZ / 3);
  assert.match(crack.inferred ?? '', /tension/);
});

for (const loseSeat of [false, true]) {
  test(loseSeat ? 'the exposed mortar at a keystone breaks progressively under its own weight'
    : 'an adjacent ring with a full mortar bed can carry the damaged opening', () => {
    const bp = archAlone({ ...WALL, arch: { width: 2.5, pier: 1, depth: 2 } });
    const lost = tickOf(1.5);
    const { sim, events } = run(bp, { ...bench, duration: 6 }, {}, s => {
      if (s.tick !== lost) return;
      // Remove the two neighbours in the front ring. Stone 11 is the
      // broad face behind the keystone. Stones 10 and 12 only meet its edges.
      for (const i of loseSeat ? [3, 5, 11] : [3, 5]) s.crumble(s.body('wedge-' + i)!, 'Test damage', 'boulder');
    }, 5);
    try {
      const drop = (id: string) => {
        const b = sim.body(id)!;
        return b.home[1] - sim.pos(b)[1];
      };
      const cracks = events.filter(e => e.type === 'release' && e.inferred?.includes('tension'));
      if (loseSeat) {
        assert.ok(cracks.length >= 2 && cracks[0].tick > lost + 10 && cracks[1].tick > cracks[0].tick);
        assert.ok(drop('wedge-4') > 1);
      } else {
        assert.equal(cracks.length, 0);
        assert.ok(Math.abs(drop('wedge-4')) < .05);
      }
      assert.ok(Math.abs(drop('wedge-25')) < .05, 'the rear ring should still carry itself');
    } finally { sim.free(); }
  });
}
