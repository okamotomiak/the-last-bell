// Read the same recording forwards and backwards, including through release.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { D, yard } from './people.lab.ts';
import { battle, model } from './wings.lab.ts';
import { yard as painted } from './packs.ts';
import { indexOf } from '../src/game/recording.ts';
import type { Painter } from '../src/game/view/painter.ts';
import { BITE_AFTER } from '../src/game/view/cables.ts';
import { tensionAt } from '../src/game/view/riding.ts';
import { tripLine, winding } from '../src/game/view/tripLine.ts';

function record(kind: 'siegeGiant' | 'golem' | 'troll', count: number) {
  const bp = D('timber', []);
  bp.seed = 1;
  const men = count === 2 ? [[-.6, 0], [0, 10]] : [[-5, 5], [5, 5], [0, 10]];
  bp.units = men.map(([x, z], i) => ({ id: 'vanguard-' + (i + 1), kind: 'vanguard', x, y: 0, z, yaw: 0 }));
  const s = yard([], { march: true, terrain: [], duration: 40 });
  return battle(bp, s, 735, {}, sim => {
    if (sim.tick === 100) sim.units.recruit(kind, 0, 5).yaw = Math.PI;
  });
}

test('the two head fittings follow the bowed face, including a long hold and a seek', async () => {
  const r = record('siegeGiant', 2), ix = indexOf(r);
  const shot = ix.barbs.find(e => e.snare === 'face')!;
  const line = ix.tether(shot.id, shot.tick + 1)!;
  assert.equal(line.shot, shot);
  assert.equal(ix.tethers.get(shot.other!)![0], line);
  assert.ok(line.end - shot.tick > 480);
  assert.ok(!tensionAt(ix, shot.other!, shot.tick + BITE_AFTER));
  const dwarf = await model('vanguard');
  let painter!: Painter;
  const draw = await painted(r, true, 'siegeGiant', p => { painter = p; p.mounts.install('vanguard', dwarf); });
  const c = painter.mounts.cables;
  const points = (t: number) => {
    draw(t);
    const hits = c.contacts.get(shot)!;
    assert.equal(hits.length, 2);
    return hits.map(h => h.at.clone());
  };
  const before = points(line.tight), after = points(line.tight + 30);
  assert.ok(before[0].y - after[0].y > .55);
  assert.ok(after[0].distanceTo(after[1]) > .18);
  assert.equal(tensionAt(ix, shot.other!, line.tight + 30)?.face, 1);
  points(line.end - 4);
  draw(line.end + 28);
  assert.ok(!c.contacts.has(shot));
  assert.equal(tensionAt(ix, shot.other!, line.end + 28), undefined);
  const again = points(line.tight + 30);
  assert.ok(again.every((v, i) => v.distanceTo(after[i]) < .005));
  draw(shot.tick - 3);
  assert.equal(c.contacts.size, 0);
});

for (const type of ['siegeGiant', 'troll'] as const) test('the two arm cables stay on separate limbs of a ' + type, async () => {
  const r = record(type, 3), ix = indexOf(r);
  const L = ix.barbs.find(e => e.snare === 'armL')!, R = ix.barbs.find(e => e.snare === 'armR')!;
  assert.notEqual(L.id, R.id);
  const t = Math.max(L.tick, R.tick) + 53;
  const hold = tensionAt(ix, L.other!, t);
  assert.ok(hold && hold.armL === 1 && hold.armR === 1 && !hold.face);
  const dwarf = await model('vanguard');
  let painter!: Painter;
  const draw = await painted(r, true, type, p => { painter = p; p.mounts.install('vanguard', dwarf); });
  const c = painter.mounts.cables;
  for (const dt of [0, 100, 25]) {
    const { at } = draw(t + dt);
    for (const [shot, near, far] of [[L, 'foreL', 'foreR'], [R, 'foreR', 'foreL']] as const) {
      const pair = c.contacts.get(shot)!;
      assert.equal(pair.length, 2);
      for (const pin of pair) {
        assert.ok(pin.at.distanceTo(at.get(near)!) < pin.at.distanceTo(at.get(far)!) * .5);
        assert.ok(Math.abs(pin.normal.length() - 1) < .001);
      }
    }
  }
});

test('the line builds around both painted ankles, then unwinds when seeking into the past', () => {
  const r = record('golem', 3), ix = indexOf(r);
  const shot = ix.barbs.find(e => e.snare === 'loop')!, line = ix.tether(shot.id, shot.tick)!;
  const legs = [new Vector3(), new Vector3(-1, 1, 5), new Vector3(-1, .2, 5),
    new Vector3(), new Vector3(1, 1, 5), new Vector3(1, .2, 5)];
  const drawn = new Map([[shot.other!, legs]]);
  const path = (t: number) => tripLine(r, line, t, drawn)!.turns[0];
  assert.equal(path(line.tight).length, 1);
  const end = line.end - 2, halfway = (line.tight + end) / 2;
  assert.ok(Math.abs(winding(r, line, end)!.arc) > 6);
  const turn = path(end);
  assert.ok(turn.length > 25 && turn.some(v => v.x > 1.3) && turn.some(v => v.x < -1.3));
  assert.ok(path(halfway).length < turn.length);
  assert.deepEqual(path(end), turn);
  assert.equal(ix.tether(shot.id, line.end), undefined);
  assert.equal(path(shot.tick).length, 1);
});
