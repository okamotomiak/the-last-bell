import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { indexOf, newRecording, type Recording } from '../src/game/recording.ts';
import { Painter } from '../src/game/view/painter.ts';
import { Simulation } from '../src/sim/sim.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { ANIM } from '../src/sim/tune.ts';
import { D } from './designs.ts';
import { RAPIER } from './lab.ts';

function fight(kind: 'guard' | 'knight', foe: 'footman' | 'zombie' | 'troll', ticks = 420, z = .55) {
  const bp = D('sandbox', []);
  bp.seed = 2;
  bp.units = [{ id: kind + '-1', kind, x: 0, y: 0, z: -.6, yaw: 0 }];
  const sc = { ...SCENARIOS.sandbox, groups: [], engines: [], impacts: [], duration: 20 }, sim = new Simulation(RAPIER, bp, sc, {});
  try {
    for (let i = 0; i < ticks; i++) { if (i === 92) sim.units.recruit(foe, 0, z); sim.step(); }
    return Object.assign(newRecording(1, bp, sc), sim.drain()) as Recording;
  } finally { sim.free(); }
}
/** Paints a recording and gives the bones of everyone drawn as well. */
function stage(r: Recording) {
  const p = new Painter(), art = p.people, folk = new Map<string, { feet: Matrix4; code: number; t: number; bones: Float32Array }>(), draw = art.draw.bind(art);
  for (const a of Object.values(art['actors'])) a['binds'] = Array.from({ length: 14 }, () => new Matrix4());
  art.draw = ((...a: Parameters<typeof draw>) => {
    draw(...a);
    if (art.rehearsing) return;
    const actor = art['actors'][a[0]], row = (actor['n'] - 1) * actor['joints'] * 16;
    folk.set(a[0], { feet: a[1].clone(), code: a[2], t: a[3], bones: (actor['poses'].value.image.data as Float32Array).slice(row, row + 14 * 16) });
  }) as typeof draw;
  const at = (tick: number) => { folk.clear(); p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null }); };
  /** A thing they hold, or a point on it, seen from between their feet. */
  const held = (who: string, item: 'spear' | 'club', v = new Vector3()) => { const m = new Matrix4(); assert.ok(art['b'][item].n, item); art['b'][item].mesh.getMatrixAt(0, m); return v.applyMatrix4(m).applyMatrix4(folk.get(who)!.feet.clone().invert()); };
  const hand = (who: string, bone: 3 | 7) => new Vector3(0, -.255, 0).applyMatrix4(new Matrix4().fromArray(folk.get(who)!.bones, bone * 16)).applyMatrix4(folk.get(who)!.feet.clone().invert());
  return { p, folk, at, held, hand };
}
const blows = (r: Recording) => indexOf(r).exchanges.filter(e => e.result !== 'windup');

test('between blows a weapon stays up and pointed at the enemy, and nothing held jumps', () => {
  const r = fight('guard', 'footman'), s = stage(r), all = blows(r);
  assert.ok(all.length > 3);
  let ready = 0, seen = 0, leap = 0, last: Vector3 | undefined;
  for (let t = 92; t <= all[3].tick; t++) {
    s.at(t);
    const tip = s.held('guard', 'spear', new Vector3(0, 0, 1.4)), butt = s.held('guard', 'spear', new Vector3(0, 0, -.7));
    if (last && t > 94) leap = Math.max(leap, tip.distanceTo(last));
    last = tip;
    if (t < all[0].tick) continue;
    seen++;
    const along = tip.clone().sub(butt).normalize();
    if (along.z > .8 && tip.y > .8) ready++;
  }
  assert.ok(ready / seen > .85, `spear on the enemy for ${ready} of ${seen} ticks`);
  assert.ok(leap < .75, 'spear point moved ' + leap.toFixed(2) + ' m in a tick');
  s.p.dispose();
});

test('the dead rear back and bring an arm down on whoever they bite', () => {
  const r = fight('guard', 'zombie', 900, 4), s = stage(r), bite = blows(r).find(e => r.bodies[e.from].type === 'zombie')!;
  assert.ok(bite, 'a bite is on record');
  const top = new Vector3(0, 0, 9), far = new Vector3(0, 9, 0);
  for (let t = 92; t < bite.tick + 8; t++) {
    s.at(t);
    if (s.folk.get('zombie')?.code !== ANIM.strike) continue;
    const a = s.hand('zombie', 3), b = s.hand('zombie', 7), high = a.y > b.y ? a : b, out = a.z > b.z ? a : b;
    if (t < bite.tick - 4 && high.y > top.y) top.copy(high);
    if (t >= bite.tick && out.z > far.z) far.copy(out);
  }
  assert.ok(top.y - far.y > .5 && far.z - top.z > .5, `the claw went from ${top.toArray().map(v => v.toFixed(2))} to ${far.toArray().map(v => v.toFixed(2))}`);
  s.p.dispose();
});

test('after a jump in the replay two fighters stand as they do when it is played', () => {
  const r = fight('knight', 'footman'), end = blows(r)[2].tick - 8, played = stage(r), sought = stage(r);
  for (let t = 1; t <= end; t++) played.at(t);
  sought.at(5); sought.at(end);
  for (const who of ['knight', 'footman']) for (const bone of [3, 7] as const) {
    const off = played.hand(who, bone).distanceTo(sought.hand(who, bone));
    assert.ok(off < .06, `${who} hand is ${off.toFixed(2)} m away after a jump`);
  }
  played.p.dispose(); sought.p.dispose();
});

test('the troll drags its club back, swings it clear of its own body and carries it low between', () => {
  const r = fight('knight', 'troll', 700), s = stage(r);
  let back = 9, swings = 0, inside = 9, low = 9;
  for (let t = 92; t < 700; t++) {
    s.at(t);
    const troll = s.folk.get('troll');
    if (!troll) continue;
    const top = s.held('troll', 'club', new Vector3(0, 0, .75));
    if (troll.code === ANIM.move) low = Math.min(low, top.y);
    if (troll.code !== ANIM.sweep) continue;
    swings++;
    if (troll.t < .5) back = Math.min(back, top.z);
    const chest = new Matrix4().fromArray(troll.bones, 0).invert().multiply(troll.feet);
    for (let k = 0; k < 8; k++) { const v = s.held('troll', 'club', new Vector3(0, 0, k * .1)).applyMatrix4(chest); if (v.y > -.1 && v.y < .5) inside = Math.min(inside, Math.hypot(v.x / .19, v.z / .15)); }
  }
  assert.ok(swings > 60);
  assert.ok(back < -.8, 'the club only went back to ' + back.toFixed(2));
  assert.ok(inside > 1, 'the club went into the troll');
  assert.ok(low < .8, 'the club is carried at ' + low.toFixed(2));
  s.p.dispose();
});
