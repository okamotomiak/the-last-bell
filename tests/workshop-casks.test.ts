import assert from 'node:assert/strict';
import test from 'node:test';
import { blank, designPlan, openDesign, stock } from '../src/game/designer.ts';
import { configureGear, orientCask } from '../src/game/workshopEdits.ts';
import { stage } from './reinforce.lab.ts';
import { gearIssue } from '../src/sim/fittings.ts';

for (const kind of ['water', 'pitch'] as const) {
  test(kind + ' can be laid down, sealed, saved and stood up again', () => {
    const bp = blank(), p = stock(bp, kind);
    p.y = .5;
    bp.pieces.push(p);
    const side = orientCask(bp, p, true);
    assert.equal(side.reason, undefined);
    const q = side.bp.pieces[0];
    assert.equal(q.y, .41);
    const sealed = configureGear(side.bp, q, { kind, sealed: true });
    if (typeof sealed === 'string') assert.fail(sealed);
    const saved = openDesign(designPlan(sealed, kind));
    if (typeof saved === 'string') assert.fail(saved);
    const copy = saved.pieces[0];
    assert.equal(copy.gear?.sealed, true);
    assert.equal(copy.roll, 90);
    assert.equal(orientCask(saved, copy, false).bp.pieces[0].y, .5);
    assert.ok(gearIssue({...copy, gear:{kind:'lever', sealed:true}, roll:0}));
  });

  test(kind + ' spills on its side only when open, then a sealed cask bursts on impact', () => {
    for (const sealed of [false, true]) {
      const bp = blank(), p = stock(bp, kind);
      bp.pieces.push({...p, y:.41, z:3, roll:90, gear:sealed ? {kind, sealed} : {kind}});
      const g = stage(bp);
      try {
        const b = g.s.body(p.id)!;
        assert.equal(g.said(/spilled/), sealed ? 0 : 1);
        if (!sealed) continue;
        b.rb.setLinvel({x:0,y:0,z:2}, true);
        g.step(40);
        assert.ok(g.s.pos(b)[2] > 3.35 && Math.abs(b.rb.angvel().x) > 1);
        assert.equal(g.said(/spilled/), 0);
        b.rb.setTranslation({x:0,y:4,z:3}, true);
        g.step(110);
        assert.ok(b.gone);
        assert.equal(g.said(/spilled/), 1);
      } finally { g.free(); }
    }
  });
}
