import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { indexOf, newRecording, type Recording } from '../src/game/recording.ts';
import { actorName } from '../src/game/view/cast.ts';
import { Painter } from '../src/game/view/painter.ts';
import { combat } from '../src/game/view/combat.ts';
import { BX, GP, GW, GY, HW, J, LH, LK, LX, OW, OZ, TP, TY } from '../src/game/view/people.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { ANIM, QP, QQ, QS, STRIDE } from '../src/sim/tune.ts';
import { D } from './designs.ts';
import { RAPIER } from './lab.ts';
import { watch } from './over-wall.lab.ts';

// Load the shipped models the way the game does, with a blank picture for the texture.
const web = globalThis.fetch;
Object.assign(globalThis, {
  self: globalThis, ProgressEvent: globalThis.ProgressEvent ?? class {}, createImageBitmap: async () => ({ width: 1, height: 1, close() {} }),
  window: globalThis,
  fetch: (r: Request | string, o?: RequestInit) => {
    const url = typeof r === 'string' ? r : r.url, name = /actors\/(\w+)\.glb/.exec(url)?.[1];
    return name ? Promise.resolve(new Response(readFileSync(new URL(`../public/actors/${name}.glb`, import.meta.url)))) : web(r, o);
  },
  Request: class extends Request { constructor(u: string | URL | Request, o?: RequestInit) { super(typeof u === 'string' && u[0] === '/' ? 'http://game' + u : u, o); } },
});
/** One of ours against one of theirs who walks in, as the battle records it. */
function fight(kind: 'guard' | 'knight', foe: 'footman' | 'troll' | 'orc' | 'shield' | 'zombie' = 'footman', away = .55, ticks = 320, seed = 2) {
  const bp = D('sandbox', []);
  bp.seed = seed;
  bp.units = [{ id: kind + '-1', kind, x: 0, y: 0, z: -.6, yaw: 0 }];
  const sc = { ...SCENARIOS.sandbox, groups: [], engines: [], impacts: [], duration: 20 }, sim = new Simulation(RAPIER, bp, sc, {});
  try {
    for (let i = 0; i < ticks; i++) { if (i === 92) sim.units.recruit(foe, 0, away); sim.step(); }
    const { bodies, events, wounds, frames } = sim.drain();
    return Object.assign(newRecording(1, bp, sc), { bodies, events, wounds, frames });
  } finally { sim.free(); }
}
async function stage(r: Recording) {
  const p = new Painter(), actors = p.people['actors'] as unknown as Record<string, { load(n: string): Promise<unknown> }>;
  for (const name of ['guard', 'knight', 'footman', 'veteran', 'shield', 'orc', 'troll']) await actors[name]?.load(name);
  return { p, draw: (tick: number) => p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null }), of: (id: string) => p['walks'].get(r.bodies.findIndex(b => b.id === id))! };
}

test('after a blow that goes home the weight comes back over a quarter of a second or more', async () => {
  const r = fight('knight'), s = await stage(r);
  const hit = indexOf(r).exchanges.filter(e => r.bodies[e.from].id === 'knight-1' && e.result === 'hit').at(-1)!, lean: number[] = [];
  for (let t = hit.tick - 40; t <= hit.tick + 75; t++) { s.draw(t); lean[t - hit.tick] = s.of('knight-1').pose[TP]; }
  // measured from where it settles: around tick 45 he still holds the sword up, off whoever lies where its point would go
  const left = (t: number) => (lean[t] - lean[75]) / (lean[0] - lean[75]);
  assert.ok(lean[0] - lean[75] > .1 && left(5) > .72 && left(28) < .25, `of the lean ${left(5)} is left after 5 ticks and ${left(28)} after 28`);
  s.p.dispose();
});

test('someone told to face the other way comes round at a pace the feet can keep', async () => {
  const r = fight('guard'), s = await stage(r), slot = r.bodies.findIndex(b => b.id === 'guard-1');
  for (const f of r.frames) if (f.tick >= 60 && f.tick < 92) [0, QQ, 0, 0].forEach((v, i) => { f.xf[slot * STRIDE + 3 + i] = v; });
  let was = NaN, fast = 0, round = 0;
  for (let t = 40; t < 90; t++) {
    s.draw(t);
    const w = s.of('guard-1'), yaw = w.yaw + w.behind, by = Math.abs(Math.atan2(Math.sin(yaw - was), Math.cos(yaw - was)));
    if (by > 0) { fast = Math.max(fast, by); round += by; }
    was = yaw;
  }
  assert.ok(round > 3 && fast < .16, `came round ${round}, at most ${fast} in a tick`);
  s.p.dispose();
});

test('in close the spear is held almost level', async () => {
  const r = fight('guard'), s = await stage(r), slot = r.bodies.findIndex(b => b.id === 'guard-1'), b = s.p.people['b'], spear = new Matrix4(), tip = new Vector3(), butt = new Vector3();
  let n = 0, steep = 0;
  for (let t = 100; t < 319; t++) {
    s.draw(t);
    const d = s.p['duels'].get(slot);
    if (t < 150 || !d || d.gap > 1.4 || d.ready < .95) continue;
    b.spear.mesh.getMatrixAt(0, spear);
    tip.set(0, 0, 1.4).applyMatrix4(spear); butt.set(0, 0, -.7).applyMatrix4(spear);
    n++; steep += Math.asin((tip.y - butt.y) / 2.1);
  }
  assert.ok(n > 100 && steep / n < .39, `the shaft slopes ${steep / n} over ${n} ticks`);
  s.p.dispose();
});

test('in close nobody holds a sword bolt upright or stays down on one knee, and an axe that goes home does not end in the ground', async () => {
  let steep = 0, waits = 0, kneels = 0, seen = 0, low = 9;
  for (const [kind, foe] of [['guard', 'footman'], ['guard', 'shield'], ['knight', 'footman'], ['guard', 'orc']] as const) {
    const r = fight(kind, foe, .55, 700, 5), s = await stage(r), hits = indexOf(r).exchanges.filter(e => e.result === 'hit' && r.bodies[e.from].type === 'orc');
    for (let t = 100; t < 699; t++) {
      s.draw(t);
      for (const [slot, b] of r.bodies.entries()) {
        const d = s.p['duels'].get(slot), w = s.p['walks'].get(slot); if (t < 150 || !b?.type || !w || !d || d.gap > 1.4 || d.ready < .95) continue;
        const P = w.pose; seen++; if (.41 * Math.cos(P[LH]) + .333 * Math.cos(P[LH] + P[LK]) < .565) kneels++;
        if (b.type !== 'guard' && b.type !== 'orc' /* now and then he waits with the axe back over the shoulder */ && !d.swing && !d.incoming) { waits++; if (P[GP] < -1) steep++; }
        if (hits.some(e => t > e.tick && t < e.tick + 14)) if (b.type === 'orc') low = Math.min(low, P[GY] - Math.sin(P[GP]) * .84);
      }
    }
    s.p.dispose();
  }
  assert.ok(steep / waits < .1, `upright for ${steep} of ${waits} ticks`);
  assert.ok(kneels / seen < .02, `down on one knee for ${kneels} of ${seen} ticks`);
  assert.ok(low > .45, `the axe goes down to ${low}`);
});

test('an axe that a shield stops comes round in one swing and is not thrown over to the other side in a moment', async () => {
  let most = 0, blows = 0;
  for (const kind of ['guard', 'knight'] as const) {
    const r = fight(kind, 'orc', .55, 700, 3 /* his axe is stopped again and again */), s = await stage(r), id = r.bodies.find(b => b.type === 'orc')!.id, slot = r.bodies.findIndex(b => b.id === id);
    for (const e of indexOf(r).exchanges.filter(e => e.from === slot && e.result === 'block' && e.tick < 680)) {
      blows++; let was = NaN;
      for (let t = e.tick - 8; t < e.tick + 10; t++) { s.draw(t); const yaw = s.of(id).pose[GW]; if (t > e.tick - 8) most = Math.max(most, Math.abs(yaw - was)); was = yaw; }
    }
    s.p.dispose();
  }
  assert.ok(blows > 1, `${blows} blocked blows`); assert.ok(most < .7, `it turns ${most} in a tick`);
});

test('someone thrown down alive lies with his hand and his sword on the ground', async () => {
  const r = fight('guard'), s = await stage(r), slot = r.bodies.findIndex(b => b.type === 'footman'), art = s.p.people['b'], sword = new Matrix4(), hilt = new Vector3(), tip = new Vector3();
  // Lay him on his back for half a second, long before anything hits him.
  for (const f of r.frames) if (f.tick >= 120 && f.tick < 150) { const o = slot * STRIDE; f.xf[o + 1] = .25 * QP; [-QQ * Math.SQRT1_2, 0, 0, QQ * Math.SQRT1_2].forEach((v, i) => { f.xf[o + 3 + i] = Math.round(v); }); f.xf[o + 8] = ANIM.move * QS; }
  let n = 0, high = 0, deep = 9;
  for (let t = 100; t < 146; t++) {
    s.draw(t);
    if (t < 128) continue;
    art.sword.mesh.getMatrixAt(0, sword); hilt.setFromMatrixPosition(sword); tip.set(0, 0, .75).applyMatrix4(sword);
    n++; high = Math.max(high, hilt.y, tip.y); deep = Math.min(deep, hilt.y, tip.y);
  }
  assert.ok(n > 15 && high < .45 && deep > -.05, `over ${n} ticks the sword is between ${deep} and ${high}`);
  s.p.dispose();
});

test('a blow at a dog comes down on its back, not at the height of a man', () => {
  const d = { guard: 0, reaction: 0, facing: 0, gap: .95, height: 0, weight: 1, focus: 1, ready: 1, turn: 1, back: 0, aside: 0, blow: 0, theirs: 0, own: 1, sin: 0, cos: 0, sum: 0, swing: { tick: 0, from: 0, to: 1, result: 'windup', pos: [0, 0, 0] } } as unknown as Parameters<typeof combat>[3];
  for (const [type, long] of [['footman', .71], ['knight', 1.17], ['axeman', .84]] as const) {
    const tip = ['dog', 'warg'].map(foe => { J.fill(0); combat(type, false, .55, { ...d, foe }, 1, .4, 0, 0); return J[GY] - Math.sin(J[GP]) * long; });
    assert.ok(tip[0] < .75 && tip[1] > .85, `${type}: the end of it is at ${tip[0]} for a dog, ${tip[1]} for the rest`);
  }
});

test('someone rolling over on the ground is not spun round with it', async () => {
  const r = fight('guard'), s = await stage(r), slot = r.bodies.findIndex(b => b.type === 'footman'), flat = new Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), roll = new Quaternion();
  for (const f of r.frames) if (f.tick >= 120 && f.tick < 165) { const o = slot * STRIDE; f.xf[o + 1] = .25 * QP; f.xf[o + 8] = ANIM.move * QS; roll.setFromAxisAngle(new Vector3(0, 1, 0), (f.tick - 120) / 12).premultiply(flat).toArray().forEach((v, i) => { f.xf[o + 3 + i] = Math.round(v * QQ); }); }
  let most = 0;
  for (let t = 100; t < 160; t++) { s.draw(t); if (t > 126) most = Math.max(most, Math.abs(s.p['walks'].get(slot)!.behind)); }
  assert.ok(most < .05, `turned ${most} from the way he lies`);
  s.p.dispose();
});

test('the club carries a troll on round and a step along, but not after the one it sent flying', async () => {
  const r = fight('guard', 'troll', 1.2), s = await stage(r), id = r.bodies.find(b => b.type === 'troll')!.id, slot = r.bodies.findIndex(b => b.id === id);
  const hit = indexOf(r).exchanges.find(e => e.from === slot && e.result === 'hit')!;
  let was = NaN, lurch = 0, round = 0, along = 0;
  for (let t = hit.tick - 30; t < hit.tick + 40; t++) {
    s.draw(t); const P = s.of(id).pose;
    if (t > hit.tick) { lurch = Math.max(lurch, Math.abs(P[OZ] - was)); round = Math.max(round, P[OW] + P[TY]); along = Math.max(along, P[OZ]); }
    was = P[OZ];
  }
  assert.ok(lurch < .035 && round > .7 && along > .25, `at most ${lurch} in a tick, ${along} along and ${round} round`);
  s.p.dispose();
});

test('a troll throws the free arm back against the swing and stops himself with a long step', async () => {
  const r = fight('guard', 'troll', 1.2), s = await stage(r), id = r.bodies.find(b => b.type === 'troll')!.id, slot = r.bodies.findIndex(b => b.id === id);
  const hit = indexOf(r).exchanges.find(e => e.from === slot && e.result === 'hit')!, arm: number[] = []; let x = 0, z = 0, step = 0;
  for (let t = hit.tick - 45; t < hit.tick + 25; t++) {
    s.draw(t); const w = s.of(id), f = w.feet[1]; arm.push(w.pose[LX]);
    if (t === hit.tick - 6) { x = f.x; z = f.z; } else if (t > hit.tick) step = Math.max(step, Math.hypot(f.x - x, f.z - z));
  }
  const fore = Math.min(...arm.slice(0, 45)), aft = Math.max(...arm.slice(45));
  assert.ok(fore < -.8 && aft > .5, `the arm goes from ${fore} to ${aft}`); assert.ok(step > .4, `the boot is set ${step} m ahead`);
  s.p.dispose();
});

test('stood up again in a moment, a man brings his spear up after him instead of whipping it round', async () => {
  for (const way of [-1, 1]) {
    const r = fight('guard'), s = await stage(r), slot = r.bodies.findIndex(b => b.id === 'guard-1'), spear = new Matrix4(), tip = new Vector3(), was = new Vector3();
    for (const f of r.frames) if (f.tick >= 40 && f.tick < 80) {
      // On his back or his face, then up within eight ticks.
      const o = slot * STRIDE, a = Math.PI / 4 * way * Math.min(1, (80 - f.tick) / 8); f.xf[o + 1] = Math.round((.25 + .6 * (1 - Math.abs(a) * 4 / Math.PI)) * QP); [Math.sin(a) * QQ, 0, 0, Math.cos(a) * QQ].forEach((v, i) => { f.xf[o + 3 + i] = Math.round(v); }); f.xf[o + 8] = ANIM.move * QS;
    }
    let leap = 0;
    for (let t = 30; t < 91; t++) { s.draw(t); s.p.people['b'].spear.mesh.getMatrixAt(0, spear); tip.set(0, 0, 1.4).applyMatrix4(spear); if (t > 66) leap = Math.max(leap, tip.distanceTo(was)); was.copy(tip); }
    assert.ok(leap < .5, `the point moves ${leap} in a tick`);
    s.p.dispose();
  }
});

test('a blow is stepped into: the back boot is set for it, follows it up and goes back', async () => {
  let steps = 0, ticks = 0;
  for (const [kind, foe] of [['guard', 'shield'], ['guard', 'footman'], ['knight', 'orc']] as const) {
    const r = fight(kind, foe, .55, 700), s = await stage(r), was = new Map<number, number>();
    for (let t = 100; t < 699; t++) {
      s.draw(t);
      for (const [slot, b] of r.bodies.entries()) {
        const d = s.p['duels'].get(slot), w = s.p['walks'].get(slot); if (!b?.type || !w || !d || d.gap > 1.4 || d.ready < .95) continue;
        if (w.feet[0].step && !was.get(slot)) steps++;
        ticks++; was.set(slot, w.feet[0].step);
      }
    }
    s.p.dispose();
  }
  assert.ok(steps / ticks * 60 > 1.5, `the back boot is lifted ${steps / ticks * 60} times a second`);
});

test('between thrusts the point of a spear is drawn back out of the other shield', async () => {
  let seen = 0, through = 0;
  for (const foe of ['footman', 'shield'] as const) {
    const r = fight('guard', foe, .55, 700), s = await stage(r), slot = r.bodies.findIndex(b => b.id === 'guard-1'), b = s.p.people['b'], spear = new Matrix4(), board = new Matrix4(), tip = new Vector3(), hits = indexOf(r).exchanges.filter(e => e.from === slot && (e.result === 'hit' || e.result === 'evade'));
    for (let t = 100; t < 699; t++) {
      s.draw(t);
      const d = s.p['duels'].get(slot); if (t < 150 || !d || d.gap > 1.4 || d.ready < .95 || hits.some(e => Math.abs(t - e.tick) < 20)) continue;
      b.spear.mesh.getMatrixAt(0, spear); b[foe === 'shield' ? 'tower' : 'round'].mesh.getMatrixAt(0, board);
      tip.set(0, 0, 1.44).applyMatrix4(spear).applyMatrix4(board.invert());
      seen++; if (tip.z < -.03 && Math.hypot(tip.x, tip.y) < .5) through++;
    }
    s.p.dispose();
  }
  assert.ok(seen > 100 && through / seen < .01, `through it for ${through} of ${seen} ticks`);
});

test('a spear goes down to a man who lies on the ground when it lands', async () => {
  const r = fight('guard'), me = r.bodies.findIndex(b => b.id === 'guard-1'), hit = indexOf(r).exchanges.find(e => e.from === me && e.result === 'hit' && !e.bash)!, o = hit.to * STRIDE;
  for (const f of r.frames) if (f.tick > hit.tick - 40 && f.tick < hit.tick + 6) { f.xf[o + 1] = .25 * QP; [-Math.SQRT1_2 * QQ, 0, 0, Math.SQRT1_2 * QQ].forEach((v, i) => { f.xf[o + 3 + i] = Math.round(v); }); }
  const s = await stage(r), spear = new Matrix4(); s.draw(hit.tick); s.p.people['b'].spear.mesh.getMatrixAt(0, spear);
  const tip = new Vector3(0, 0, 1.44).applyMatrix4(spear);
  assert.ok(tip.y < .75, `the point is ${tip.y} above the ground`);
  s.p.dispose();
});

test('whoever holds the big shield strikes round it, not through it', async () => {
  const r = fight('guard', 'shield', .55, 900), s = await stage(r), slot = r.bodies.findIndex(b => b.type === 'shield'), b = s.p.people['b'], sword = new Matrix4(), board = new Matrix4(), hilt = new Vector3(), tip = new Vector3();
  let seen = 0, through = 0;
  for (let t = 110; t < 899; t++) {
    s.draw(t); if (!((s.p['duels'].get(slot)?.ready ?? 0) > .9)) continue;
    b.sword.mesh.getMatrixAt(0, sword); b.tower.mesh.getMatrixAt(0, board); board.invert();
    hilt.set(0, 0, .1).applyMatrix4(sword).applyMatrix4(board); tip.set(0, 0, .71).applyMatrix4(sword).applyMatrix4(board); seen++;
    if (hilt.z < 0 === tip.z < 0) continue;
    hilt.lerp(tip, hilt.z / (hilt.z - tip.z)); if (Math.abs(hilt.x) < .32 && Math.abs(hilt.y) < .6) through++;
  }
  assert.ok(seen > 200 && through / seen < .07, `through it for ${through} of ${seen} ticks`);
  s.p.dispose();
});

test('a troll steps far out into the swing before the club gets there', () => {
  const d = { guard: 0, reaction: 0, facing: 0, gap: 1.8, height: 0, weight: 1, focus: 1, ready: 1, turn: 1, back: 0, aside: 0, blow: 0, theirs: 0, foe: 'guard', own: 1, sin: 0, cos: 0, sum: 0, swing: { tick: 0, from: 0, to: 1, result: 'windup', pos: [0, 0, 0] } } as unknown as Parameters<typeof combat>[3];
  // where the front sole is ahead of where he stands
  const boot = (p: number) => { J.fill(0); combat('troll', true, p, d, 2, .4, 0, 0); return J[OZ] - Math.sin(J[LH]) * .41 - Math.sin(J[LH] + J[LK]) * .333; };
  assert.ok(boot(.5) - boot(.2) > .2, `${boot(.2)} ahead as he winds up, ${boot(.5)} as it comes round`);
});

test('a blade that fells someone goes on through him, also when the recording ends the swing there', async () => {
  const r = fight('knight', 'footman', .55, 900), slot = r.bodies.findIndex(b => b.id === 'knight-1'), s = await stage(r), sword = new Matrix4(), at = new Vector3();
  const last = indexOf(r).exchanges.filter(e => e.from === slot && e.result === 'hit').at(-1)!;
  const tip = (t: number) => { s.draw(t); s.p.people['b'].longsword.mesh.getMatrixAt(0, sword); return new Vector3(0, 0, .9).applyMatrix4(sword); };
  const met = tip(last.tick); let far = 0;
  for (let t = last.tick + 1; t < last.tick + 16; t++) far = Math.max(far, tip(t).distanceTo(met));
  assert.ok(far > 1, `the point goes on for ${far.toFixed(2)} m`);
  s.p.dispose();
});

test('a shield is carried out of the way of the own sword, and does not jump there', async () => {
  const r = fight('guard'), s = await stage(r); let was = NaN, most = 0;
  for (let t = 110; t < 300; t++) { s.draw(t); const x = s.of('footman-1').pose[BX]; if (t > 110) most = Math.max(most, Math.abs(x - was)); was = x; }
  assert.ok(most < .15, `${most.toFixed(2)} m aside in one tick`);
  s.p.dispose();
});

test('after a fight the hand goes to its place on the spear without the elbow flying round', async () => {
  const r = fight('guard', 'footman', .55, 620), s = await stage(r), art = s.p.people, guard = art['actors'].guard, set = guard.set.bind(guard), draw = art.draw.bind(art), hand = new Vector3(), was = new Vector3(); let on = false, most = 0;
  guard.set = (i, m, b) => { if (on && i === 10) hand.set(0, -.255, 0).applyMatrix4(m); return set(i, m, b); };
  art.draw = (...a) => { on = !art.rehearsing && a[25] === 'guard-1'; draw(...a); on = false; };
  for (let t = 440; t < 619; t++) { s.draw(t); if (t > 440) most = Math.max(most, hand.distanceTo(was)); was.copy(hand); }
  assert.ok(most < .4, `the hand jumps ${most.toFixed(2)} m in one tick`);
  s.p.dispose();
});

test('a strike that is broken off well after it landed is let go, not taken up again', async () => {
  const r = fight('knight', 'footman', .55, 900), slot = r.bodies.findIndex(b => b.id === 'footman-1'), hit = indexOf(r).exchanges.find(e => e.from === slot && e.result !== 'windup')!;
  // it lands and swings on for some ticks, and only then does something else come between
  hit.result = 'hit';
  for (const f of r.frames) if (f.tick > hit.tick + 7) f.xf[slot * STRIDE + 8] = 0;
  const s = await stage(r); s.draw(hit.tick + 5); assert.ok(s.p['duels'].get(slot)?.swing, 'the swing goes on');
  s.draw(hit.tick + 12); assert.equal(s.p['duels'].get(slot)?.after, undefined);
  s.p.dispose();
});

test('a man who is hit rocks back from it and turns his face away for a quarter of a second', async () => {
  const back: number[] = [], aside: number[] = [];
  for (const kind of ['guard', 'knight'] as const) {
    const r = fight(kind), s = await stage(r);
    for (const hit of indexOf(r).exchanges.filter(e => e.result === 'hit' && r.bodies[e.to]?.kind === 'unit' && r.bodies[e.to]!.died > e.tick + 40).slice(0, 3)) {
      const id = r.bodies[hit.to]!.id, lean: number[] = [], face: number[] = [];
      for (let t = hit.tick - 30; t <= hit.tick + 20; t++) { s.draw(t); if (t >= hit.tick) { const { pose } = s.of(id); lean.push(pose[TP]); face.push(pose[HW]); } }
      back.push(lean[0] - lean[15]); aside.push(Math.max(...face.map(v => Math.abs(v - face[0]))));
    }
    s.p.dispose();
  }
  const mid = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1];
  if (process.env.SHOW) console.log(back, aside);
  assert.ok(back.length > 2 && mid(back) > .2 && mid(aside) > .25, `after a quarter of a second he is ${mid(back)} further back, his face ${mid(aside)} aside`);
});

test('an orc who strikes at the end of his run throws his chest back over the boot that stops him', async () => {
  const bp = D('sandbox', []), sc = { ...SCENARIOS.sandbox, groups: [], engines: [], impacts: [], duration: 20 };
  bp.seed = 2; bp.units = [{ id: 'guard-1', kind: 'guard', x: 0, y: 0, z: -.6, yaw: 0 }];
  const sim = new Simulation(RAPIER, bp, sc, {}); for (let i = 0; i < 420; i++) { if (i === 20) sim.units.recruit('orc', 0, 6); sim.step(); }
  const r = Object.assign(newRecording(1, bp, sc), sim.drain()); sim.free();
  const w = await watch(r, r.bodies.find(b => b?.type === 'orc')!.id), v = new Vector3(), x = new Vector3(), lean: number[] = []; let ran = 0;
  for (let t = 60; t < 400 && lean.length < 30; t++) {
    const d = w.see(t); if (!d) continue;
    const up = v.setFromMatrixColumn(d.chest, 1).normalize(), ahead = x.setFromMatrixColumn(d.chest, 2).setY(0).normalize(), now = Math.asin(up.dot(ahead));
    if (d.code === ANIM.move) ran = now; else if (ran && d.code === ANIM.strike) lean.push(now);
  }
  if (process.env.SHOW) console.log(ran, Math.min(...lean));
  assert.ok(ran > .3 && Math.min(...lean) < -.1, `from ${ran} on the run to ${Math.min(...lean)}`);
});

test('struck by one man while another already winds up, he does not jump from one lean to the next', async () => {
  const bp = D('sandbox', []), sc = { ...SCENARIOS.sandbox, groups: [], engines: [], impacts: [], duration: 20 };
  bp.seed = 2; bp.units = (['guard', 'knight', 'guard'] as const).map((kind, i) => ({ id: `${kind}-${i}`, kind, x: (i - 1) * .7, y: 0, z: -.6, yaw: 0 }));
  const sim = new Simulation(RAPIER, bp, sc, {}); for (let i = 0; i < 620; i++) { if (i === 20) for (const x of [-.4, .4]) sim.units.recruit('orc', x, 1.2); sim.step(); }
  const r = Object.assign(newRecording(1, bp, sc), sim.drain()); sim.free();
  let most = 0, where = '';
  for (const b of r.bodies.filter(b => b?.type === 'orc')) {
    const w = await watch(r, b.id); let was: Vector3 | undefined;
    for (let t = 60; t < Math.min(600, b.died); t++) { const d = w.see(t), far = was && d ? d.hips.distanceTo(was) : 0; was = d?.hips; if (far > most) { most = far; where = `${b.id} at ${t}`; } }
  }
  if (process.env.SHOW) console.log(most, where);
  assert.ok(most < .13, `his hips jump ${most} m: ${where}`);
});

test('after the blow the free arm of a troll sinks back slowly instead of whipping round', async () => {
  const r = fight('guard', 'troll', 1.2), s = await stage(r), id = r.bodies.find(b => b.type === 'troll')!.id, slot = r.bodies.findIndex(b => b.id === id);
  const hit = indexOf(r).exchanges.find(e => e.from === slot && e.result === 'hit')!; let was: number | undefined, fast = 0;
  for (let t = hit.tick - 30; t < hit.tick + 60; t++) { s.draw(t); const lx = s.of(id).pose[LX]; if (t > hit.tick + 16) fast = Math.max(fast, Math.abs(lx - was!)); was = lx; }
  if (process.env.SHOW) console.log(fast);
  assert.ok(fast < .08, `the arm swings by ${fast} in a tick`);
  s.p.dispose();
});

test('a zombie that reaches somebody goes into its first blow still bent forward', async () => {
  const r = fight('guard', 'zombie', 2.2), w = await watch(r, 'zombie-1'), bent: number[] = []; let hit = 0;
  for (let t = 94; t < 318 && !hit; t++) { const d = w.see(t); if (!d) continue; const c = d.chest.elements; bent.push(Math.atan2(-c[9], Math.hypot(c[8], c[10]))); if (d.code === ANIM.strike) hit = t; }
  for (let t = hit + 1; t < hit + 12; t++) { const c = w.see(t)!.chest.elements; bent.push(Math.atan2(-c[9], Math.hypot(c[8], c[10]))); }
  const last = bent.slice(-14), jerk = Math.max(...last.slice(1).map((v, i) => Math.abs(v - last[i]))); if (process.env.SHOW) console.log('bent from', hit, last.map(v => v.toFixed(2)).join(' '));
  assert.ok(hit, 'it never struck'); assert.ok(jerk < .06, `the trunk comes up by ${jerk.toFixed(2)} in one tick`); assert.ok(last.at(-1)! > last[0] - .2, `it stands up from ${last[0].toFixed(2)} to ${last.at(-1)!.toFixed(2)}`);
});
