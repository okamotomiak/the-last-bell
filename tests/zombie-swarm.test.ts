import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { Painter } from '../src/game/view/painter.ts';
import { Show } from '../src/game/view/show.ts';
import { zombieScene } from '../src/game/view/zombieScene.ts';

/** Five of the dead on one man, from the gallery, painted without a screen. */
function crowd(what: 'swarm' | 'mob') {
  const g = new Show({}); assert.ok(zombieScene(g, what)); const r = g.make(), p = new Painter(), art = p.people, draw = art.draw.bind(art);
  for (const a of Object.values(art['actors'])) a['binds'] = Array.from({ length: 14 }, () => new Matrix4());
  let folk: { type: string; bones: Float32Array }[] = [];
  art.draw = ((...a: Parameters<typeof draw>) => { draw(...a); if (art.rehearsing) return; const actor = art['actors'][a[0]], row = (actor['n'] - 1) * actor['joints'] * 16; folk.push({ type: a[0], bones: (actor['poses'].value.image.data as Float32Array).slice(row, row + 14 * 16) }); }) as typeof draw;
  const at = (tick: number) => { folk = []; p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null }); return folk; };
  const joint = (f: { bones: Float32Array }, bone: number, y = 0) => new Vector3(0, y, 0).applyMatrix4(new Matrix4().fromArray(f.bones, bone * 16)); // 0 hips, 1 head, 3 and 7 forearms
  return { p, at, joint, duels: p['duels'] };
}

test('of several dead on one man each does its own part, and all but the second row have their hands on him', () => {
  const s = crowd('swarm'); let held = 0, seen = 0, bites = 0;
  for (let t = 150; t < 330; t++) {
    const folk = s.at(t); if (t < 260) continue; const man = folk.find(f => f.type === 'mason')!, dead = folk.filter(f => f.type === 'zombie'); assert.equal(dead.length, 5);
    const mobs = [...s.duels['active'].values()].map(d => d.mob).filter(m => m !== undefined); assert.equal(mobs.length, 5); assert.ok(mobs.every(m => m.by > .8), 'they do not know they are a swarm');
    assert.deepEqual([mobs.filter(m => m.front > .7).length, mobs.filter(m => m.beside > .7).length, mobs.filter(m => m.behind > .7).length, mobs.filter(m => m.row > .7).length], [1, 2, 1, 1]);
    const line = [s.joint(man, 1), s.joint(man, 3, -.255), s.joint(man, 7, -.255), s.joint(man, 2), s.joint(man, 6), s.joint(man, 3), s.joint(man, 7), s.joint(man, 0)], near = (v: Vector3) => Math.min(...line.map(q => q.distanceTo(v)));
    for (const z of dead.slice(0, 4)) { seen++; if (Math.min(near(s.joint(z, 3, -.255)), near(s.joint(z, 7, -.255))) < .36) held++; if (near(s.joint(z, 1)) < .36) bites++; }
  }
  if (process.env.SHOW) console.log('held', held / seen, 'at him with the head', bites / seen);
  assert.ok(held > seen * .85, `only ${(100 * held / seen).toFixed(0)} % of the time a hand is on him`); assert.ok(bites > seen * .3, `the mouths are at him only ${(100 * bites / seen).toFixed(0)} % of the time`);
  s.p.dispose();
});

test('nothing in a swarm leaps from one tick to the next, and a jump in the replay shows the same', () => {
  for (const what of ['swarm', 'mob'] as const) {
    const s = crowd(what), last: Vector3[] = []; let most = 0, kept: Vector3[] = [];
    for (let t = 150; t < 330; t++) {
      const all = s.at(t).flatMap(f => [0, 1, 3, 7].map(b => s.joint(f, b))); all.forEach((v, i) => { assert.ok(Number.isFinite(v.x + v.y + v.z)); if (last[i] && t > 152) most = Math.max(most, v.distanceTo(last[i])); last[i] = v; });
      if (t === 300) kept = all;
    }
    if (process.env.SHOW) console.log(what, 'fastest', most);
    assert.ok(most < .16, `${what}: ${most.toFixed(2)} m in one tick`);
    s.at(20); s.at(300).flatMap(f => [0, 1, 3, 7].map(b => s.joint(f, b))).forEach((v, i) => assert.ok(v.distanceTo(kept[i]) < .06, `${what}: ${i} is ${v.distanceTo(kept[i]).toFixed(2)} m away after a jump`));
    s.p.dispose();
  }
});
