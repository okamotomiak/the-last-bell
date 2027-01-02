import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { clubAt, indexOf, newRecording, type Recording } from '../src/game/recording.ts';
import { behind, combat, hunger } from '../src/game/view/combat.ts';
import { cleft, fateAt } from '../src/game/view/gore.ts';
import { Painter } from '../src/game/view/painter.ts';
import { BO, BP, BW, BX, BY, BZ, GP, GW, GY, GZ, HP, J, LE, LX, OW, OZ, RA, RE, RH, RK, RX, ST, TP, TY, newWalk } from '../src/game/view/people.ts';
import { Simulation } from '../src/sim/sim.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { ANIM } from '../src/sim/tune.ts';
import { D } from './designs.ts';
import { RAPIER } from './lab.ts';

function fight(kind: 'guard' | 'knight' | 'mason', foe: 'footman' | 'zombie' | 'troll' | 'shield' | 'orc', ticks = 420, z = .55, second = false, seed = 2) {
  const bp = D('sandbox', []);
  bp.seed = seed;
  bp.units = [{ id: kind + '-1', kind, x: 0, y: 0, z: -.6, yaw: 0 }];
  const sc = { ...SCENARIOS.sandbox, groups: [], engines: [], impacts: [], duration: 20 }, sim = new Simulation(RAPIER, bp, sc, {});
  try {
    for (let i = 0; i < ticks; i++) { if (i === 92) { sim.units.recruit(foe, 0, z); if (second) sim.units.recruit(foe, .8, z + .5); } sim.step(); }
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
    const actor = art.model(a[0], a[8])!, row = (actor['n'] - 1) * actor['joints'] * 16;
    folk.set(a[0], { feet: a[1].clone(), code: a[2], t: a[3], bones: (actor['poses'].value.image.data as Float32Array).slice(row, row + 14 * 16) });
  }) as typeof draw;
  const at = (tick: number) => { folk.clear(); p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null }); };
  /** A thing they hold, or a point on it, seen from between their feet. */
  const held = (who: string, item: 'spear' | 'club' | 'longsword' | 'heater' | 'tower' | 'round', v = new Vector3()) => { const m = new Matrix4(); assert.ok(art['b'][item].n, item); art['b'][item].mesh.getMatrixAt(0, m); return v.applyMatrix4(m).applyMatrix4(folk.get(who)!.feet.clone().invert()); };
  const hand = (who: string, bone: 3 | 7) => new Vector3(0, -.255, 0).applyMatrix4(new Matrix4().fromArray(folk.get(who)!.bones, bone * 16)).applyMatrix4(folk.get(who)!.feet.clone().invert());
  return { p, folk, at, held, hand };
}
const blows = (r: Recording) => indexOf(r).exchanges.filter(e => e.result !== 'windup');
/** Where a point fixed to one of someone's bones is in the world. */
const on = (s: ReturnType<typeof stage>, who: string, bone: number, y: number) => new Vector3(0, y, 0).applyMatrix4(new Matrix4().fromArray(s.folk.get(who)!.bones, bone * 16));
const thing = (s: ReturnType<typeof stage>, item: 'spear' | 'longsword' | 'heater' | 'tower') => { const m = new Matrix4(); s.p.people['b'][item].mesh.getMatrixAt(0, m); return m; };

test('a parried knight or orc lifts the knee, kicks from a planted boot and draws back as the other falls', () => {
  for (const [who, foe, seed] of [['knight', 'orc', 2], ['orc', 'knight', 3]] as const) {
    const r = fight('knight', 'orc', 320, .55, false, seed), s = stage(r);
    try {
      const own = blows(r).filter(e => r.bodies[e.from].type === who);
      const hit = own.find(e => e.kick && e.result === 'hit');
      assert.ok(hit, who);
      assert.equal(own[own.indexOf(hit) - 1].result, 'parry');
      assert.ok(r.events.some(e => e.type === 'fall' && e.tick === hit.tick && e.id === r.bodies[hit.to].id));
      const foot = (leg: 5 | 9) => on(s, who, leg, -.333).applyMatrix4(s.folk.get(who)!.feet.clone().invert());
      for (let t = hit.tick - 36; t <= hit.tick + 34; t++) {
        s.at(t);
        if (t === hit.tick - 10) assert.ok(foot(5).y > .4 && foot(5).z < .6, who + ' folds the knee');
        if (t === hit.tick) {
          const heel = foot(5), target = on(s, foe, 0, 0).applyMatrix4(s.folk.get(who)!.feet.clone().invert());
          assert.ok(heel.y > .7 && heel.z > .85 && heel.distanceTo(target) < .45, who + ' reaches the waist');
          assert.ok(foot(9).y < .25, who + ' keeps the other boot low');
        }
      }
      assert.ok(foot(5).y < .3 && foot(5).z < .35, who + ' returns to guard');
    } finally { s.p.dispose(); }
  }
});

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
    // On the enemy, not straight ahead of the guard's own feet: a spear held under the right arm comes in from the side.
    const along = tip.clone().sub(butt).setY(0), foe = on(s, 'footman', 0, .25).applyMatrix4(s.folk.get('guard')!.feet.clone().invert()).sub(butt), off = Math.abs(along.x * foe.z - along.z * foe.x) / along.length();
    if (along.z > 0 && off < .25 && tip.y > .8) ready++;
  }
  assert.ok(ready / seen > .85, `spear on the enemy for ${ready} of ${seen} ticks`);
  assert.ok(leap < .75, 'spear point moved ' + leap.toFixed(2) + ' m in a tick');
  s.p.dispose();
});

test('claws stop at a shield that stops them, and the shield jumps', () => {
  const r = fight('guard', 'zombie', 1500, 4), s = stage(r), stops = blows(r).filter(e => r.bodies[e.from].type === 'zombie' && e.result === 'block'); let deep = 0, seen = 0, shakes = 0;
  assert.ok(stops.length, `${stops.length} blocked bites`);
  const last = stops.at(-1)!.tick + 14, tilt: number[] = [];
  for (let t = 92; t < last; t++) {
    s.at(t); const e = stops.find(e => t >= e.tick - 12 && t < e.tick + 14); if (!e) continue;
    const P = s.p['walks'].get(e.to)!.pose, back = s.folk.get('guard')!.feet.clone().invert();
    if (t >= e.tick - 1) tilt.push(P[BP]); if (t === e.tick + 13) { let n = 0; for (let i = 2; i < tilt.length; i++) if ((tilt[i] - tilt[i - 1]) * (tilt[i - 1] - tilt[i - 2]) < 0) n++; if (n && Math.max(...tilt) - Math.min(...tilt) > .1) shakes++; tilt.length = 0; }
    if (t < e.tick - 1 || s.folk.get('zombie')?.code !== ANIM.strike) continue;
    for (const b of [3, 7] as const) { const h = s.hand('zombie', b).applyMatrix4(s.folk.get('zombie')!.feet).applyMatrix4(back); if (Math.abs(h.x - P[BX]) < .28 && Math.abs(h.y - P[BY]) < .4) { seen++; if (h.z < P[BZ] - .12) deep++; } }
  }
  assert.ok(seen > 5 && deep / seen < .1, `a claw is through the board for ${deep} of ${seen} ticks`);
  assert.ok(shakes === stops.length, `the board jumps at ${shakes} of ${stops.length}`);
  s.p.dispose();
});

test('no two arms of the dead go up together: one claw is cocked, the other gropes ahead of him lower down', () => {
  // How high a hand is over its shoulder, in arms' lengths, from the angles of the shoulder and the elbow.
  const over = (x: number, e: number) => { const up = -(J[x] + J[TP]); return -(Math.cos(up) + Math.cos(up - J[e])) / 2; }, cocked: number[] = [];
  for (let i = 0; i < 60; i++) { const p = .32, seed = (5 * i + 4.5) / 389; // these claw, the rest bite
    hunger(p, seed, 400, 0, 0); const [low, high] = [over(RX, RE), over(LX, LE)].sort((a, b) => a - b);
    assert.ok(high > .1 && low < .15 && high - low > .25, `the ${i}th at ${p}: ${low.toFixed(2)} and ${high.toFixed(2)}`); cocked.push(high);
  }
  assert.ok(Math.max(...cocked) - Math.min(...cocked) > .15, `all of them the same: ${(Math.max(...cocked) - Math.min(...cocked)).toFixed(2)}`);
});

test('the dead reach out for whoever they bite, close their hands on him and put their mouth to his neck', () => {
  let near = 0; const r = fight('mason', 'zombie', 900, 4), s = stage(r), all = blows(r).filter(e => r.bodies[e.from].type === 'zombie' && e.result === 'hit');
  assert.ok(all.length, 'a bite is on record');
  for (const bite of all) {
    s.at(bite.tick - 22); if (s.folk.get('zombie')?.code !== ANIM.strike) continue; const a = s.hand('zombie', 3), b = s.hand('zombie', 7);
    s.at(bite.tick); if (!s.folk.get('mason') || !s.folk.get('zombie')) continue; const mouth = on(s, 'zombie', 1, 0), neck = on(s, 'mason', 1, 0), off = Math.hypot(mouth.x - neck.x, mouth.z - neck.z);
    if (process.env.SHOW) console.log('bite', bite.tick, a.toArray().map(v => v.toFixed(2)), b.toArray().map(v => v.toFixed(2)), off.toFixed(2), (mouth.y - neck.y).toFixed(2));
    if (Math.min(a.y, b.y) > .95 && Math.min(a.z, b.z) > .3 && off < .42 && Math.abs(mouth.y - neck.y) < .3) near++;
  }
  assert.ok(near >= all.length * .6, `only ${near} of ${all.length} blows were bites`);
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

test('two shield bearers keep their faces behind their boards, the boards apart and the elbow from flipping', () => {
  const r = fight('guard', 'shield', 700), s = stage(r), boards = [['guard', 'heater', .27, .36], ['shield', 'tower', .33, .6]] as const, last = new Vector3(), first = blows(r)[0].tick;
  let face = -9, cross = 0, leap = 0, high = -9, seen = 0, code = -1;
  for (let t = 92; t < 700; t++) {
    s.at(t);
    const up = boards.every(([who]) => s.folk.get(who) && s.folk.get(who)!.code !== ANIM.down && s.folk.get(who)!.feet.elements[5] > .8); // knocked flat, the board lies on the ground
    if (!up || t < first - 40) { code = -1; continue; }
    seen++;
    const m = boards.map(([, item]) => thing(s, item)), back = m.map(v => v.clone().invert());
    boards.forEach(([who, , w, h], i) => {
      const head = on(s, who, 1, .12).applyMatrix4(back[i]);
      if (Math.abs(head.x) < w && Math.abs(head.y) < h) face = Math.max(face, head.z);
      const [, , W, H] = boards[1 - i];
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) { const v = new Vector3(x * w * .8, y * h * .8, 0).applyMatrix4(m[i]).applyMatrix4(back[1 - i]); if (Math.abs(v.x) < W && Math.abs(v.y) < H) cross = Math.max(cross, -v.z); }
    });
    const g = s.folk.get('guard')!, elbow = on(s, 'guard', 3, 0).applyMatrix4(g.feet.clone().invert());
    if (code === ANIM.strike && g.code === ANIM.strike) leap = Math.max(leap, elbow.distanceTo(last));
    last.copy(elbow); code = g.code;
    high = Math.max(high, on(s, 'shield', 3, 0).applyMatrix4(new Matrix4().fromArray(s.folk.get('shield')!.bones, 16).invert()).y);
  }
  const said = `${seen} ticks, face ${face.toFixed(3)}, boards ${cross.toFixed(3)}, elbow ${leap.toFixed(3)}`;
  assert.ok(seen > 150, said);
  assert.ok(face < -.05, 'a face is at its own board: ' + said);
  assert.ok(cross < .1, 'the boards are in each other: ' + said);
  assert.ok(leap < .2, 'the elbow flips: ' + said);
  assert.ok(high < .02, `his sword elbow comes ${high.toFixed(2)} m up before his own face`);
  s.p.dispose();
});

test('spear and long sword are at the body on the tick they hit', () => {
  for (const [kind, item, to] of [['guard', 'spear', 1.4], ['knight', 'longsword', 1.17]] as const) {
    const r = fight(kind, 'footman'), s = stage(r), hit = blows(r).find(e => e.result === 'hit' && r.bodies[e.from].type === kind)!;
    for (let t = 92; t <= hit.tick; t++) s.at(t);
    const m = thing(s, item), a = on(s, 'footman', 0, 0), b = on(s, 'footman', 1, .12), d = b.clone().sub(a);
    let gap = 9;
    for (let k = 0; k <= 20; k++) { const v = new Vector3(0, 0, to * k / 20).applyMatrix4(m), u = Math.max(0, Math.min(1, v.clone().sub(a).dot(d) / d.lengthSq())); gap = Math.min(gap, v.distanceTo(a.clone().addScaledVector(d, u)) - .13); }
    assert.ok(gap < .1, `${kind} hits ${gap.toFixed(2)} m short`);
    s.p.dispose();
  }
});

test('a knight on guard holds the sword low and forward, point at the enemy, and never through himself', () => {
  const r = fight('knight', 'troll', 700), s = stage(r);
  let good = 0, seen = 0, inside = 9;
  for (let t = 100; t < 700; t++) {
    s.at(t);
    const k = s.folk.get('knight'), foe = s.folk.get('troll');
    if (!k || !foe || k.code === ANIM.down || new Vector3().setFromMatrixPosition(k.feet).distanceTo(new Vector3().setFromMatrixPosition(foe.feet)) > 2.2) continue;
    const tip = s.held('knight', 'longsword', new Vector3(0, 0, 1.17)), hilt = s.held('knight', 'longsword'), slope = Math.atan2(tip.y - hilt.y, Math.hypot(tip.x - hilt.x, tip.z - hilt.z));
    const chest = new Matrix4().fromArray(k.bones, 0).invert().multiply(k.feet);
    for (let i = 1; i < 9; i++) { const v = s.held('knight', 'longsword', new Vector3(0, 0, i * .13)).applyMatrix4(chest); if (v.y > 0 && v.y < .45) inside = Math.min(inside, Math.hypot(v.x / .15, v.z / .11)); }
    if (k.code === ANIM.strike && k.t > .12 && k.t < .8) continue;
    seen++;
    if (slope > .3 && slope < 1.13 && tip.z > hilt.z + .3 && hilt.y < 1.3) good++;
  }
  assert.ok(seen > 60 && good / seen > .5, `on guard for ${good} of ${seen} ticks`);
  assert.ok(inside > 1, 'the sword went into the knight: ' + inside.toFixed(2));
  s.p.dispose();
});

test('a shield knocked aside does not pull its hand into the chest', () => {
  const at = (yaw: number) => { const P = new Float32Array(newWalk().pose.length); P[BO] = 1; P[BZ] = .1; P[BW] = yaw; behind(P, 'guard', { walls: new Float32Array(18).fill(9) } as never, 1, 0, 0, 0); return P[BZ]; };
  assert.ok(Math.abs(at(0) - .21) < 1e-6 && at(1.06) > .35 && at(-1.06) > .35, `the board is ${at(1.06)} m ahead`);
});

test('one of the dead throws his shoulders into a blow, and the other hand comes down after the first', () => {
  const swing = (seed: number, take: () => number) => Array.from({ length: 101 }, (_, i) => { hunger(i / 100, seed, 0, 0, 0); return take(); }), wide = (v: number[]) => Math.max(...v) - Math.min(...v);
  const top = (v: number[]) => v.indexOf(Math.min(...v));
  const chest = wide(swing(.41, () => J[TY])), right = top(swing(.14, () => J[RX])), left = top(swing(.14, () => J[LX])); // .14 claws with both hands
  assert.ok(chest > .95, `the chest turns ${chest}`);
  assert.ok(Math.abs(right - left) >= 8, `the hands are highest at ${right} and ${left} hundredths`);
});

test('four of the dead in five go for him with the teeth and both hands, the fifth claws, and no arm stands out behind the back', () => {
  const at = (n: number) => { hunger(.36, (n + .5) / 389, 0, 0, 0); return Math.abs(J[RX] - J[LX]); }, all = Array.from({ length: 40 }, (_, n) => at(n));
  all.forEach((apart, n) => assert.ok(n % 5 === 4 ? apart > .4 : apart < .4, `the ${n}th has its arms ${apart.toFixed(2)} apart`));
  for (let i = 0; i < 40; i++) for (let p = 0; p < 1; p += .05) { hunger(p, i / 40 + .003, 0, 0, 0); const behind = Math.max(J[RX], J[LX]) + J[TP]; assert.ok(behind < .3, `an arm ${behind.toFixed(2)} behind the back at ${p.toFixed(2)}`); }
});

test('behind a big shield it is the hips and not the wrist that carry a blow', () => {
  const r = fight('guard', 'shield', 900), s = stage(r), slot = r.bodies.findIndex(b => b.type === 'shield'), all = indexOf(r).exchanges, goes: number[] = [];
  for (const e of all) if (e.from === slot && e.result === 'windup') {
    const land = all.find(x => x.from === slot && x.result !== 'windup' && x.tick > e.tick); if (!land || land.tick - e.tick > 50) continue;
    let back = 9, on = -9; for (let t = e.tick; t < land.tick + 10; t++) { s.at(t); const z = s.p['walks'].get(slot)!.pose[OZ]; if (t < land.tick - 5) back = Math.min(back, z); else on = Math.max(on, z); }
    goes.push(on - back);
  }
  assert.ok(goes.length > 1 && goes.reduce((a, b) => a + b) / goes.length > .31, `the hips go in ${goes.map(g => g.toFixed(2))} m`);
  s.p.dispose();
});

test('a troll winds up far behind himself, and the club comes up slowly after the blow', () => {
  // He winds up like a batter: the club stands up behind his shoulder, it does not lie out behind him. And it goes on up over his other shoulder with what it has left.
  const r = fight('knight', 'troll', 700), s = stage(r); let back = 9, rise = 0, last: number | undefined;
  for (let t = 92; t < 700; t++) {
    s.at(t); const troll = s.folk.get('troll'); if (troll?.code !== ANIM.sweep) { last = undefined; continue; }
    const top = s.held('troll', 'club', new Vector3(0, 0, .75));
    if (troll.t < .5) back = Math.min(back, top.z); else if (troll.t > .66 && last !== undefined) rise = Math.max(rise, top.y - last);
    last = top.y;
  }
  assert.ok(back < -1.3, `the club went back to ${back}`);
  assert.ok(rise < .11, `the club came up ${rise} m in a tick`);
  s.p.dispose();
});

test('a guard sinks on to his back boot when something strikes his shield', () => {
  const r = fight('guard', 'footman', 900), s = stage(r), stops = blows(r).filter(e => r.bodies[e.to].type === 'guard' && e.result === 'block'); assert.ok(stops.length);
  const gives = stops.map(e => { const at = (t: number) => { s.at(t); const w = s.p['walks'].get(e.to)!.pose; return w[OZ]; }; const was = at(e.tick - 1); let far = 0; for (let t = e.tick; t < e.tick + 10; t++) far = Math.max(far, was - at(t)); return far; });
  assert.ok(Math.min(...gives) > .125, `his hips give ${gives}`);
  s.p.dispose();
});

test('the club of a troll is heard just before every blow, and not from one that fell', () => {
  const r = fight('knight', 'troll', 900, .55, false, 3), x = indexOf(r), troll = r.bodies.findIndex(b => b.type === 'troll'), mine = x.exchanges.map((e, i) => ({ e, i })).filter(({ e }) => e.from === troll);
  let n = 0; for (let k = 0; k + 1 < mine.length; k++) if (mine[k].e.result === 'windup' && mine[k + 1].e.result !== 'windup') { n++; assert.equal(mine[k + 1].e.tick - clubAt(r, mine[k].i), 14); }
  assert.ok(n > 2, `${n} blows`);
  x.down.set(r.bodies[troll].id, mine[0].e.tick + 5); assert.equal(clubAt(r, mine[0].i), -1);
});
test("the troll's club is not stopped before his shin: its weight takes it and him on round past his hip", () => {
  const r = fight('guard', 'troll', 900, 4), s = stage(r), blow = blows(r).find(e => r.bodies[e.from].type === 'troll' && (e.result === 'hit' || e.result === 'evade'))!;
  assert.ok(blow, 'a swing is on record');
  let round = -9, chest = -9;
  for (let t = 92; t < blow.tick + 34; t++) { s.at(t); if (t < blow.tick) continue; const P = s.p['walks'].get(blow.from)!.pose; round = Math.max(round, P[GW] + P[OW]); chest = Math.max(chest, P[TY] + P[OW] + P[ST]); }
  if (process.env.SHOW) console.log('troll', round, chest);
  assert.ok(round > 2.3 && chest > .8, `the club gets round to ${round.toFixed(2)}, the chest to ${chest.toFixed(2)}`);
  s.p.dispose();
});

test('the troll takes the club in both hands and sweeps it level through everybody, at the height of a chest, and to one who jumps there in the replay it looks the same', () => {
  const r = fight('guard', 'troll', 900, 4), s = stage(r), cold = stage(r), blow = blows(r).find(e => r.bodies[e.from].type === 'troll' && (e.result === 'hit' || e.result === 'evade'))!, end = new Vector3(0, 0, .6);
  const tip = [-6, 0, 6].map(d => { for (let t = blow.tick + (d === -6 ? -70 : d - 5); t <= blow.tick + d; t++) s.at(t); return s.held('troll', 'club', end.clone()); }), [before, hit, past] = tip;
  assert.ok(tip.every(v => v.y > 1.15 && v.y < 1.7), `the thick end is at ${tip.map(v => v.y.toFixed(2)).join(', ')} m`);
  assert.ok(before.x < -1.2 && Math.abs(hit.x) < .5 && past.x > 1.2 && hit.z > 1.6, `it goes from ${before.x.toFixed(2)} over ${hit.x.toFixed(2)} to ${past.x.toFixed(2)} m beside him`);
  const foot = s.held('troll', 'club', new Vector3(0, 0, -.25)), along = end.clone().copy(past).sub(foot).normalize();
  for (const b of [3, 7] as const) { const v = s.hand('troll', b).sub(foot), off = v.addScaledVector(along, -v.dot(along)).length(); assert.ok(off < .06, `hand ${b} is ${off.toFixed(2)} m off the club`); }
  cold.at(blow.tick + 6); const jumped = cold.held('troll', 'club', end.clone()); assert.ok(jumped.distanceTo(past) < .35, `after a jump the club is ${jumped.distanceTo(past).toFixed(2)} m from where it was played to`);
  s.p.dispose(); cold.p.dispose();
});

test('struck while he draws back, a knight keeps his point off the ground, and a long sword gathers way before it lands', () => {
  // The blow of an orc that gets through at .3 of his own swing, as it throws him back.
  const swing = { result: 'hit', tick: 116 } as never, d = { ready: 1, gap: 1.24, swing: {}, lands: swing, last: swing, foe: 'orc', guard: .9, reaction: .8, incoming: { result: 'hit' }, comes: { result: 'hit', tick: 100 }, theirs: 0, height: 0, blow: 0 } as never as Parameters<typeof combat>[3];
  for (let blow = 0; blow < 4; blow++) { J.fill(0); combat('knight', false, .35, Object.assign(d, { blow, cleave: blow === 2 ? 1.6 : undefined }), 1, .5, 104, 0); const tip = J[GY] - 1.17 * Math.sin(J[GP]); assert.ok(tip > 1.3, `blow ${blow}: the point sinks to ${tip.toFixed(2)} m`); }
  // From there to the hit the hands have more than eight ticks.
  Object.assign(d, { guard: 0, reaction: 0, incoming: undefined, comes: undefined, blow: 0, cleave: undefined }); const z = (p: number) => { J.fill(0); combat('knight', false, p, d, 1, .5, 104, 0); return J[GZ] + J[OZ]; }, back = z(.3), all = z(.55) - back;
  assert.ok((z(.43) - back) / all > .34, `at .43 the hands are ${((z(.43) - back) / all).toFixed(2)} of the way`);
});

test('whoever strikes at a dog bends right down to it', () => {
  const swing = { result: 'hit', tick: 116 } as never, d = (foe: string) => ({ ready: 1, gap: .9, swing: {}, lands: swing, last: swing, foe, guard: 0, reaction: 0, theirs: 0, height: 0, blow: 0 }) as never as Parameters<typeof combat>[3];
  const bend = (foe: string) => { J.fill(0); combat('footman', false, .55, d(foe), 1, .5, 116, 0); return J[TP]; }, dog = bend('dog'), man = bend('orc');
  if (process.env.SHOW) console.log('bend', dog, man);
  assert.ok(dog - man > .5, `only ${(dog - man).toFixed(2)} further than to a man`);
});

test('the step that carries a cut in is not added to the reach of the arm, nor lost from it', () => {
  // At the moment it lands the hands are where the blow was worked out for, however far he steps: a long sword that parries does not come in at his own belly.
  const at = (kind: string, result: string, gap: number) => { const e = { result, tick: 116 } as never; J.fill(0); combat(kind, false, .55, { ready: 1, gap, swing: {}, lands: e, last: e, foe: result === 'hit' ? 'zombie' : 'footman', guard: 0, reaction: 0, theirs: 0, height: 0, blow: 0 } as never as Parameters<typeof combat>[3], 1, .5, 116, 0); return J[GZ] + J[OZ]; };
  const parry = at('knight', 'parry', .9), axe = at('axeman', 'hit', .7), far = at('footman', 'hit', 1.1);
  assert.ok(parry > 0, `a knight parries with his hands ${parry.toFixed(2)} m ahead of where he stood`);
  assert.ok(axe > .13, `an axe lands with the hands ${axe.toFixed(2)} m ahead`); assert.ok(far < .46, `a sword at arm's length has its hand ${far.toFixed(2)} m ahead`);
});

test('after a killing cut the blade stays out to the far side and takes a third of a second to come back, also when the next blow is already on its way', () => {
  const d = { guard: 0, reaction: 0, facing: 0, gap: 1.3, height: 0, weight: 0, focus: 0, ready: 1, turn: 0, back: 0, aside: 0, blow: 1, theirs: 0, foe: 'orc', own: 0, sin: 0, cos: 0, sum: 0, cut: 1.5, last: { tick: 100 }, swing: { tick: 105, bash: false } } as never as Parameters<typeof combat>[3];
  // Which way the blade points as seen from the feet, s ticks after it went home. The next blow began five after.
  const way = (s: number) => { J.fill(0); combat('knight', false, (s - 5) / 60, Object.assign(d, { since: s }), 1, .5, 100 + s, 0); return J[GW] + J[OW]; };
  const ways = Array.from({ length: 24 }, (_, i) => way(i + 6)), steps = ways.slice(1).map((v, i) => ways[i] - v); if (process.env.SHOW) console.log('blade', ways.map(v => v.toFixed(2)).join(' '));
  assert.ok(Math.max(...ways) > 2.1 && Math.max(...steps) < .13, `it is thrown back by ${Math.max(...steps).toFixed(2)} in a tick`);
});

test('a knight falls over his front knee with the blade, a footman pulls his shoulder back first, and the heel of a guard is down soon after the thrust', () => {
  const d = { guard: 0, reaction: 0, facing: 0, gap: .9, height: 0, weight: 0, focus: 0, ready: 1, turn: 0, back: 0, aside: 0, blow: 0, theirs: 0, foe: 'orc', own: 0, sin: 0, cos: 0, sum: 0, lands: { result: 'hit' }, swing: { tick: 100, bash: false } } as never as Parameters<typeof combat>[3];
  const at = (who: string, p: number) => { J.fill(0); combat(who, false, p, d, 1, .5, 100 + p * 60, 0); return { hips: J[OZ], bent: J[TP], turned: J[OW] + J[TY], heel: J[RA] + J[RH] + J[RK] }; };
  const back = at('knight', .27), over = at('knight', .58), coil = at('footman', .28), out = at('footman', .56), show = [over.hips - back.hips, over.bent - back.bent, out.turned - coil.turned, at('guard', .8).heel];
  if (process.env.SHOW) console.log(show.map(v => v.toFixed(2)).join(' '));
  assert.ok(show[0] > .3 && show[1] > .3, `the knight goes ${show[0].toFixed(2)} m in and bends by ${show[1].toFixed(2)}`); assert.ok(show[2] > 1, `the footman turns by ${show[2].toFixed(2)}`); assert.ok(show[3] < .15, `the heel is up by ${show[3].toFixed(2)}`);
});

test('painted from a battle too the blade of a killing cut comes back without a jerk', () => {
  const r = fight('knight', 'footman', 400, 1, true), slot = r.bodies.findIndex(b => b?.id === 'knight-1'), k = blows(r).find(e => e.from === slot && e.result === 'hit' && cleft(fateAt(r, r.bodies[e.to].id, e.tick), e.tick))!;
  assert.ok(k, 'one takes something off');
  // The next blow is on its way already. The last of the cut fades out under it and is not dropped at once.
  const s = stage(r), ways: number[] = []; s.p.people.gore = true;
  for (let t = k.tick - 40; t < k.tick + 25; t++) { s.at(t); const P = (s.p as unknown as { walks: Map<number, { pose: Float32Array }> }).walks.get(slot)!.pose; if (t > k.tick + 12) ways.push(P[GW] + P[OW]); }
  const steps = ways.slice(1).map((v, i) => ways[i] - v); if (process.env.SHOW) console.log('back', steps.map(v => v.toFixed(2)).join(' '));
  assert.ok(ways[0] - ways.at(-1)! > .5 && Math.max(...steps) < .56, `it is thrown back by ${Math.max(...steps).toFixed(2)} in a tick`); s.p.dispose();
});
