// The movie camera, the camera on one soldier, slow motion, rides and highlights, on two whole battles.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import type { Blueprint, V3 } from '../src/sim/model.ts';
import { POSE, alive, frameAt, headTick, indexOf, newRecording, pose, type Recording } from '../src/game/recording.ts';
import { isDown } from '../src/game/story.ts';
import { camOf } from '../src/game/store.ts';
import { Director, blocksAt, clearRide, clearTo, highlights, rideAt, ridesOf, slowMotion, thickest, watching, type Picture, type Setting } from '../src/game/view/director.ts';
import { clipAt, starOf } from '../src/game/view/operator.ts';
import { atLens } from '../src/game/view/cinema.ts';
import { facing, killerOf, nextStar, starAt, turnTo } from '../src/game/view/soldier.ts';
import { defense } from './campaign-designs.ts';
import { build, DESIGNS } from './early.answers.ts';
import { RAPIER } from './lab.ts';

function fight(id: string, bp: Blueprint, secs: number): Recording {
  const sc = SCENARIOS[id], sim = new Simulation(RAPIER, id === 'edrun-bridge' ? { ...bp, seed: bp.seed + 4 } : bp, sc, {});
  try { while (!sim.ended && sim.tick < secs * 60) sim.step(); const d = sim.drain(), bodies: Recording['bodies'] = []; for (const b of d.bodies) bodies[b.slot] = b; return Object.assign(newRecording(1, bp, sc), d, { bodies, ended: true }); } finally { sim.free(); }
}
const bridge = fight('edrun-bridge', defense(SCENARIOS['edrun-bridge']), 62), ladders = fight('ladders', build('ladders', DESIGNS.ladders.best), 60);
const home = { look: [0, 1, 4] as V3, d: 24 }, dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const eye3 = ([x, y, z]: V3) => ({ x, y, z });
interface Shown { t: number; kind: string; p: Picture; take: object; ride: boolean }
/** Films a whole battle at 60 pictures a second. */
function shoot(r: Recording, live: boolean, more: Partial<Setting> = {}): Shown[] {
  const d = new Director(), p: Picture = { eye: [0, 0, 0], look: [0, 0, 0], fov: 40 }, out: Shown[] = [];
  for (let t = 5; t < headTick(r) - 1;) { d.film(r, t, 1 / 60, 0, { until: live ? t + 18 : headTick(r) - 2, replay: !live, home, calm: false, aspect: 16 / 9, ground: () => 0, ...more }, p); out.push({ t, kind: d.take!.kind, take: d.take!, ride: !!d.ride, p: { eye: [...p.eye], look: [...p.look], fov: p.fov } }); t += live ? 1 : slowMotion(r, t, null, d.ride); }
  return out;
}
const cuts = (s: Shown[]) => s.reduce<Shown[][]>((a, x) => { if (a.at(-1)?.[0].take === x.take) a.at(-1)!.push(x); else a.push([x]); return a; }, []);

for (const [name, r] of [['bridge', bridge], ['ladders', ladders]] as const) for (const live of [true, false]) test(`the movie camera films ${name} ${live ? 'live' : 'in a replay'} without a jump inside a shot`, () => {
  const all = shoot(r, live), takes = cuts(all);
  for (const x of all) { assert([...x.p.eye, ...x.p.look, x.p.fov].every(Number.isFinite), `a broken picture at ${x.t}`); assert(x.p.eye[1] > .2, `under the ground at ${x.t}`); assert(dist(x.p.eye, x.p.look) > (x.ride ? .3 : 3), `${x.kind} is ${dist(x.p.eye, x.p.look)} m away at ${x.t}`); }
  for (const s of takes) for (let i = 1; i < s.length; i++) if (!s[i].ride) assert(dist(s[i].p.eye, s[i - 1].p.eye) < .2, `${s[i].kind} jumps ${dist(s[i].p.eye, s[i - 1].p.eye)} m at ${s[i].t}`);
  const whole = takes.slice(0, -1).filter(s => !s[0].ride).map(s => s.length / 60); assert(whole.every(n => n > 1.3 && n < 9), `shots last ${whole.map(n => n.toFixed(1))}`);
  assert(new Set(takes.map(s => s[0].kind)).size >= 3, 'one kind of shot after another'); assert(takes.filter(s => s[0].kind === 'wide').length < takes.length / 2, 'mostly the whole yard');
  // two shots in a row never look at one thing from nearly the same place
  let alike = 0; for (let i = 1; i < takes.length; i++) if (!takes[i][0].ride && !takes[i - 1][0].ride && dist(takes[i - 1].at(-1)!.p.eye, takes[i][0].p.eye) < 1 && dist(takes[i - 1].at(-1)!.p.look, takes[i][0].p.look) < 1) alike++; assert.equal(alike, 0);
});
test('most of the time nothing stands between the movie camera and its subject', () => {
  const all = shoot(bridge, false).filter((x, i) => i % 20 === 0 && x.kind !== 'wide' && !x.ride); let hidden = 0; for (const x of all) { const u = clearTo(x.p.look, x.p.eye, blocksAt(bridge, x.t)); if (u > .15 && u < .97) hidden++; } assert(hidden / all.length < .2, `${hidden} of ${all.length}`);
});
test('a paused film stands still, and calm views do not turn', () => {
  const d = new Director(), p: Picture = { eye: [0, 0, 0], look: [0, 0, 0], fov: 40 }, s: Setting = { until: 9e9, replay: true, home, calm: false, aspect: 1.8, ground: () => 0 }; d.film(bridge, 1200, .02, 0, s, p); d.film(bridge, 1200, .5, 0, s, p); const was = structuredClone(p); d.film(bridge, 1200, 0, 0, s, p); d.film(bridge, 1200, 0, 0, s, p); assert.deepEqual(p, was);
  for (const c of cuts(shoot(ladders, true, { calm: true }))) if (c[0].kind === 'wide') assert(dist(c[0].p.eye, c.at(-1)!.p.eye) < .01);
});
test('a live film never looks further ahead than the battle has gone', () => {
  const cut = 1500, short: Recording = { ...bridge, frames: bridge.frames.filter(f => f.tick <= cut + 18), events: bridge.events.filter(e => e.tick <= cut + 18), bodies: bridge.bodies }, p: Picture = { eye: [0, 0, 0], look: [0, 0, 0], fov: 40 }, q = structuredClone(p), s: Setting = { until: cut + 18, replay: false, home, calm: false, aspect: 1.8, ground: () => 0 };
  new Director().film(short, cut, 0, 0, s, p); new Director().film(bridge, cut, 0, 0, s, q); assert.deepEqual(p.look, q.look);
});
test('a ride follows an arrow from the bow to whoever it kills, on a clear line', () => {
  const rides = ridesOf(bridge); assert(rides.length > 3); let free = 0;
  for (const q of rides) { assert(q.to > q.from); assert(isDown(bridge, q.hit!, q.to + 12), 'nobody died of it'); const open = clearRide(bridge, q, () => 0); if (!open) continue; free++; const p: Picture = { eye: [0, 0, 0], look: [0, 0, 0], fov: 40 }; let last: V3 | null = null; for (let t = q.from; t <= q.to + 60; t++) { assert(rideAt(bridge, open, t, p)); if (last) assert(dist(last, p.eye) < 1.5, `jumps ${dist(last, p.eye)}`); last = [...p.eye]; } assert(dist(p.eye, p.look) > 1.2, 'inside whoever was hit'); }
  assert(free > rides.length / 3, `${free} of ${rides.length}`);
});
test('on a ride the lens never comes inside anybody: not the archer it starts from, nobody on the way and not whoever is hit', () => {
  let flown = 0; for (const q of ridesOf(bridge)) {
    const open = clearRide(bridge, q, () => 0); if (!open) continue; flown++; const p: Picture = { eye: [0, 0, 0], look: [0, 0, 0], fov: 40 }, buf = new Float32Array(POSE);
    for (let t = q.from; t <= q.to + 66; t++) { rideAt(bridge, open, t, p); const fi = frameAt(bridge, t); for (const b of bridge.bodies) if (b?.kind === 'unit' && alive(b, t) && pose(bridge, b.slot, t, fi, buf)) {
      const [wide, half] = b.dims, foot = buf[1] - wide - half, top = foot + (isDown(bridge, b.id, t) ? wide : wide + half) * 2, gap = Math.hypot(Math.max(0, Math.hypot(p.eye[0] - buf[0], p.eye[2] - buf[2]) - wide), Math.max(0, foot - p.eye[1], p.eye[1] - top)); assert(gap > .5, `${gap.toFixed(2)} m from ${b.id} at ${t}, on the way from ${q.by} to ${q.hit}`);
    } }
  }
  assert(flown > 2, `${flown} flown`);
});
test('a film shows whoever it is close to whole, and leaves out only whoever the lens would go through', () => {
  const man: V3 = [.28, .57, 0], giant: V3 = [1.1, 1.6, 0], eye = (x: number, y = 1.5) => ({ x, y, z: 0 });
  assert.equal(atLens([0, .85, 0], man, eye(2.3)), 0, 'where the camera once stood to see an arrow strike'); assert.equal(atLens([0, .85, 0], man, eye(.9)), 0); assert.equal(atLens([0, .85, 0], man, eye(.3)), 1);
  assert.equal(atLens([0, 2.7, 0], giant, eye(1.7)), 0); assert.equal(atLens([0, 2.7, 0], giant, eye(1.2)), 1); assert.equal(atLens([0, .85, 0], man, eye(0, 2.4)), 0, 'from above');
  // and on a ride that is nobody at all
  for (const q of ridesOf(bridge)) { const open = clearRide(bridge, q, () => 0); if (!open) continue; const p: Picture = { eye: [0, 0, 0], look: [0, 0, 0], fov: 40 }, buf = new Float32Array(POSE); for (let t = q.from; t <= q.to + 66; t += .5) { rideAt(bridge, open, t, p); const fi = frameAt(bridge, t); for (const b of bridge.bodies) if (b?.kind === 'unit' && alive(b, t) && pose(bridge, b.slot, t, fi, buf)) assert.equal(atLens(buf, b.dims, eye3(p.eye)), 0, `${b.id} fades at ${t}`); } }
});
test('time slows for the biggest moments and for the followed soldier only', () => {
  const big = bridge.events.find(e => e.type === 'down' && /^troll/.test(e.id)); if (big) assert(slowMotion(bridge, big.tick) < .5);
  const small = bridge.events.find(e => e.type === 'down' && /^guard/.test(e.id) && !bridge.events.some(o => o !== e && Math.abs(o.tick - e.tick) < 70 && (o.masonry || o.type === 'blast' || o.type === 'bell-fell' || o.type === 'down' && !/^(guard|archer|orc|orcbow|warg)-/.test(o.id)))); if (small) { assert.equal(slowMotion(bridge, small.tick), 1); assert(slowMotion(bridge, small.tick, small.id) < .5); }
  assert(big || small, 'nobody died'); assert.equal(slowMotion(bridge, 30), 1);
});
test('the highlights take half a minute to a minute, in order and without overlap', () => {
  for (const r of [bridge, ladders]) { const h = highlights(r), n = h.reduce((a, c) => a + watching(r, c), 0); assert(n >= 28 && n <= 60, `${n} s`); for (let i = 1; i < h.length; i++) assert(h[i].from >= h[i - 1].to); assert(h.every(c => c.from >= 0 && c.to <= headTick(r))); assert.equal(clipAt(h, h[1].from), 1); assert.equal(clipAt(h, 1e9), -1); }
});
test('the soldier camera picks somebody alive, goes on to the next and to the killer', () => {
  const r = bridge, t = 1700, last = [...indexOf(r).slot.keys()].filter(k => /^guard-/.test(k) && !isDown(r, k, 600)).at(-1)!, id = starOf(r, null, t)!; assert(!isDown(r, id, t)); assert.equal(starOf(r, last, 600), last);
  const seen = new Set<string>(); let at: string | null = 'guard-1'; for (let i = 0; i < 40; i++) { at = nextStar(r, at, 600); assert(at && r.bodies[indexOf(r).slot.get(at)!].side === 'home'); seen.add(at); } assert(seen.size > 4); assert.equal(nextStar(r, nextStar(r, 'guard-1', 600), 600, true), 'guard-1');
  const dead = r.events.find(e => e.type === 'down' && killerOf(r, e.id, e.tick + 5)); assert(dead, 'no killer lived'); assert.equal(nextStar(r, dead.id, dead.tick + 5), killerOf(r, dead.id, dead.tick + 5)); assert.notEqual(nextStar(r, dead.id, dead.tick + 5, false, false), dead.id);
  const s = starAt(r, last, 600)!; assert(s.tall > 1.5 && s.tall < 2.2); assert(Math.abs(s.at[1]) < 6); const foe = facing(r, s, 600); if (foe) assert(foe.every(Number.isFinite)); assert.equal(starAt(r, 'nobody', 600), null);
  assert(Math.abs(turnTo(3, -3, 1) - (2 * Math.PI - 3)) < 1e-9, 'turns the short way');
});
test('the game keeps the camera only where there is a battle to film', () => {
  const g = { cam: 'movie' as const, cinema: false, screen: 'play' as const, phase: 'run' as const, rec: bridge, leaving: null, ending: null }; assert.equal(camOf(g), 'movie'); assert.equal(camOf({ ...g, phase: 'build' }), 'free'); assert.equal(camOf({ ...g, cinema: true }), 'free'); assert.equal(camOf({ ...g, rec: null }), 'free'); assert.equal(camOf({ ...g, leaving: 'build' }), 'free');
});
test('the highlights open and close from the air, look down on the crowd once and slow down at most twice', () => {
  for (const r of [bridge, ladders]) { const h = highlights(r); assert.equal(h[0].kind, 'arrive'); assert.equal(h.at(-1)!.kind, 'depart'); assert(h.filter(c => c.kind === 'above').length <= 1); assert(h.filter(c => c.hero).length <= 2); for (const c of h) { if (c.cut) assert(c.cut > c.from && c.cut < c.to); if (!c.hero && !c.ride && !c.pace) assert.equal(slowMotion(r, (c.from + c.to) / 2, null, null, c), 1); } }
  // only where the fight leaves four quiet seconds between its best moments, which the one at the bridge does not
  assert(highlights(ladders).some(c => c.kind === 'above'), 'never from above');
});
test('the highlights go up into the air at the end, however late the last great blow falls', () => {
  const upTo = (t: number): Recording => ({ ...bridge, frames: bridge.frames.filter(f => f.tick <= t), events: bridge.events.filter(e => e.tick <= t) });
  for (let t = 1500; t <= headTick(bridge); t += 24) {
    const r = upTo(t), h = highlights(r), z = h.at(-1)!; assert.equal(z.kind, 'depart', `no last look at a fight that ends at ${t}`); assert(z.to - z.from >= 60 && z.to < headTick(r));
    for (const c of h) if (c.hero) assert(c.hero < c.to, `cut off before it happens, ${c.hero} in a fight that ends at ${t}`);
  }
});
test('the movie camera looks straight down on a battle now and then, live too', () => {
  const crowd = thickest(bridge, 1500); assert(crowd && crowd.n > 6); const seen = cuts(shoot(bridge, true)).filter(s => s[0].kind === 'above'); assert(seen.length >= 1); for (const s of seen) for (const x of s) assert(x.p.eye[1] - x.p.look[1] > 1.5 * Math.hypot(x.p.eye[0] - x.p.look[0], x.p.eye[2] - x.p.look[2]), 'not from above');
});
