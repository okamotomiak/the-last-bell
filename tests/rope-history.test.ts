import test from 'node:test';
import assert from 'node:assert/strict';
import { addBuilt, newRecording, ropeVersions } from '../src/game/recording.ts';
import { plan } from '../src/sim/layout.ts';
import type { Fastening } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';

test('rewinding shows the accepted cables, including reroutes, deletion and same-tick undo', () => {
  const site = SCENARIOS.sandbox;
  const rec = newRecording(1, plan(site, [['post', -2, 1], ['post', 2, 1], ['post', 0, 2]], null), site);
  const direct: Fastening = {
    id: 'rope-1', kind: 'rope', a: 'post-1', b: 'post-2', cable: { a: [0, 1, 0], b: [0, 1, 0] },
  };
  const moved: Fastening = { ...direct, cable: { ...direct.cable!, via: { id: 'post-3', point: [0, 1, 0] }, slack: 0.5 } };
  const wired: Fastening = { ...moved, rig: { mode: 'wire', dx: 0, dz: 0, threshold: 150, wire: [-1, 0, 1, 0] } };
  function edit(tick: number, before: Fastening | null, after: Fastening | null, accepted = true) {
    rec.commands.push({ tick, cmd: { type: 'editRope', at: tick, before, after } });
    if (accepted) addBuilt(rec, [
      { pieces: [], fastenings: [], untied: before ? [before.id] : [] },
      { pieces: [], fastenings: after ? [after] : [], untied: [] },
    ]);
  }
  edit(10, null, direct);
  edit(15, direct, moved, false);
  edit(20, direct, moved);
  edit(25, moved, wired);
  edit(30, wired, null);
  edit(40, null, wired);
  edit(40, wired, direct);
  const versions = ropeVersions(rec.blueprint, rec.cableEdits);
  const at = (t: number) => versions.filter(v => v.from <= t && t < v.until).map(v => v.f);
  assert.deepEqual([40, 35, 29, 20, 19.9, 10, 9, 25, 30].map(at),
    [[direct], [], [wired], [moved], [direct], [direct], [], [wired], []]);
  assert.deepEqual(rec.blueprint.fastenings, [direct]);
});
