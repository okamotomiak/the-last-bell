'use client';
// ?gallery shows every body and state from a made-up recording, without the simulator.
// Options: row=0..10 (folk: one kind through one swing), scene=infernal (with only=<kind>&move=<what>, see infernalMove)|pieces|masonry|timber|breaks|engines|people|folk|fighters|beasts|gore|golem|dornak|zombear|torn|village|traps|earth|castle|load, only= (fighters: <kind>-stand|walk|run|work|light|duel|open; gore, golem: armshot|mangonel|trap|crawl|death, dornak: approach|attack|unloading|leaving|death, traps: fall, zombear: stand|walk|approach|attack|climb|hunt|death), land=ice (snow and ice), state=build|worn|many (village, n of them), sky, rain, wind, t (seconds, frozen), cam=x,y,z,tx,ty,tz, q=low, sel=id, isolate, cinema.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { live } from './live.ts';
import { earthScene } from './earthScene.ts';
import { bodyShape, isInfernalKind, type InfernalKind } from '../../sim/roster.ts';
import { FAN } from '../../sim/volley.ts';
import { HZ, LOST, QS, tickOf, } from './types.ts';
import { SPEC, UNIT_KINDS, surfaceAt, BUILDINGS, type Kind, type Rect, type Scenario, type V3, type Weather } from '../../sim/model.ts';
import { ballistic, hash } from '../../sim/math.ts';
import { ANIM, type Exchange, } from '../../sim/tune.ts';
import { player, useGame } from '../store.ts';
import Scene from '../Scene.tsx';
import type { Harm, Wound } from '../../sim/wounds.ts';
import { goreScene } from './goreScene.ts';
import { HANG, HEAVE, pull, type Climb } from '../../sim/zombear.ts';
import { ACT, GOLEM_POSE, } from '../../sim/golem.ts';
import { dornakScene } from './dornakScene.ts';
import { golemScene } from './golemScene.ts';
import { reinforceScene } from './reinforceScene.ts';
import { crewScene } from './crewScene.ts';
import { fighterScene } from './fighterScene.ts';
import { Show, cyc, tip, type Anim } from './show.ts';
import { chip, shatter, solid } from '../../sim/shards.ts';
import { HOWS, type Tear } from '../../sim/tears.ts';
import type { BodyMeta } from './types.ts';
import { limbScene } from './limbScene.ts';

const RAID = ['footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'crew'] as const;
export const act = (code: number, T = 1.1, o = 0): Anim => (t, a) => { a[8] = code + Math.min(0.999, (((t / T + o) % 1) + 1) % 1) * 0.999; };
export const walk = (dx: number, dz: number, len: number, o = 0, code = 0): Anim => (t, a) => { const L = Math.hypot(dx, dz), s = (((t * 2.1 + o * len) % len) + len) % len; a[0] += (dx / L) * s; a[2] += (dz / L) * s; a[8] = code; };
export const burn = (k = 0.9): Anim => (t, a) => { a[8] = Math.min(k, Math.max(0, (t + 1.5) * 0.5)); };

function pieces(o: Partial<Scenario>) {
  const g = new Show({ ...o, moats: [{ x0: 5.2, x1: 9.2, z0: 3.6, z1: 6 }] }), row = (kind: Kind, z: number, x0: number, dx: number, yaw = 0, roll?: number) => { const e = roll === undefined ? {} : { roll }; g.put(kind, x0, z, yaw, e); g.put(kind, x0 + dx, z, yaw, { ...e, wear: 0.55 }, (_, a) => { a[9] = 0.45; }); g.put(kind, x0 + dx * 2, z, yaw, e, burn()); };
  row('post', 2, -8.5, 0.9); row('beam', 3.6, -7.6, 2.7); row('plank', 4.9, -7.6, 2.7); row('brace', 0.4, -7.6, 2.4, 0, 45); row('stone', 6.2, -8.4, 1.2); row('block', 7.9, -8, 1.7);
  const a = g.arch(-1.6, 0, 6.8), L = g.pieces.length; void a; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.put('stone', 1.2 + i * 0.91, 7.2, 0, { y: 0.25 + j * 0.502 }); g.tie('mortar', g.pieces.slice(L - 7).map(p => p.id));
  const k = g.pieces.length; g.put('post', 0.4, 2.6); g.put('post', 2.6, 2.6); g.put('beam', 1.5, 2.6); g.put('post', 0.4, 4.6); g.put('post', 2.6, 4.6); g.put('beam', 1.5, 4.6); g.put('plank', 1.5, 3.2, 0); g.put('plank', 1.5, 4.0, 0); g.tie('iron', g.pieces.slice(k).map(p => p.id));
  g.put('gate', 4.6, 0.6); g.put('gate', 7.6, 0.6, 0, {}, (t, q) => { q[8] = Math.min(1, Math.max(0, (t - 1) / 2)); q[1] += 2.15 * q[8]; });
  const h = SPEC.bridge.size[2] / 2; g.put('bridge', 7.2, 4.8, 0, { y: 0.1 }, (t, q) => { const u = 1 - Math.min(1, Math.max(0, (t - 2) / 3)), an = -1.4 * u; q[8] = 1 - u; q[1] += -Math.sin(an) * h; q[2] += -h + Math.cos(an) * h; tip(q, [1, 0, 0], an); });
  const log = (x: number, cut: [boolean, boolean], ang: number) => g.body('log', 'post', 'home', [0.2, 1.1, 0.2], [x, 0.2, 9.4], 0, (_, q) => tip(q, [0, 0, 1], ang), { cut }); log(-8.2, [false, true], 1.45); log(-6.8, [true, false], 1.65); g.body('stone', 'stone', 'home', [0.5, 0.5, 0.5], [-5.2, 0.25, 9.4], 15, undefined, { cut: [false, true] }); g.body('stone', 'stone', 'home', [0.4, 0.5, 0.5], [-4.5, 0.25, 9.5], -10, undefined, { cut: [true, false] }); g.body('boulder', undefined, 'raid', [0.4, 0.4, 0.4], [-3.2, 0.4, 9.4], 0); g.body('bolt', undefined, 'raid', [0.05, 1.4, 0.05], [-2, 0.2, 9.4], 0, (_, q) => tip(q, [0, 0, 1], 1.5)); g.body('ladder', 'ladder', 'raid', [0.55, 4.8, 0.1], [3.8, 2.3, 8], 0, (_, q) => tip(q, [1, 0, 0], -0.3));
  return g;
}
/** Cut stones from a brick to a pillar and a long lintel, beside walls of one size, to see that the surface keeps its scale. */
function masonry(o: Partial<Scenario>) {
  const g = new Show(o), cut = (kind: 'stone' | 'block', x: number, z: number, d: V3, yaw = 0, wear = 0) => g.put(kind, x, z, yaw, { cut: d, wear });
  ([[.3, .2, .3], [.5, .5, .5], [.9, .5, .5], [1.8, .5, .5], [3, .5, .5]] as V3[]).reduce((x, d) => (cut('stone', x + d[0] / 2, 6.4, d), x + d[0] + .3), -5);
  ([[.4, 2.4, .4], [1, 1.6, .5], [1.4, .7, .7], [2.6, 1.4, 1]] as V3[]).reduce((x, d) => (cut('block', x + d[0] / 2, 4.6, d), x + d[0] + .35), -5); cut('stone', 4, 5, [2.6, .12, 1.6], 30); cut('stone', 3.6, 6.9, [.9, .5, .5], 25, .6);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) g.put('stone', -4.6 + i * .91, 2.2, 0, { y: .25 + j * .502 }); for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) g.put('block', 1.7 + i * 1.41, 2.2, 0, { y: .35 + j * .702 }); g.arch(0, 0, -1.2); return g;
}
/** The greatest stones a player can cut, beside common ones: whole, worn, short of a corner, cracked in two, burst, and ground to a heap. */
function stones(o: Partial<Scenario>) {
  const g = new Show(o), big: V3 = [3, 1.8, 2], worn = (k: number): Anim => (_, a) => { a[9] = k; };
  const put = (type: 'stone' | 'block', d: V3, x: number, z: number, more: Partial<BodyMeta> = {}, f?: Anim) => g.body('stone', type, 'home', d, [x, d[1] / 2, z], 0, f, more);
  const pieces = (type: 'stone' | 'block', of: V3, n: number, x: number, z: number, apart: number) => shatter({ of, cuts: [] }, [.1, of[1] / 2, 0], n, 77).forEach(s => { const k = solid(s)!; g.body('stone', type, 'home', k.dims, [x + k.at[0] * (1 + apart), k.dims[1] / 2, z + k.at[2] * (1 + apart)], 0, worn(.2), { parent: 'x', born: 90, cut: [true, true], shard: s }); });
  put('block', big, -7.4, -3); put('block', big, -3.6, -3, {}, worn(.45)); const corner = chip({ of: big, cuts: [] }, [1.5, .9, 1], .24, 5)!; put('block', big, .2, -3, { shard: corner }, worn(.7)); pieces('block', big, 2, 4.4, -3, .25); pieces('block', big, 6, 9.2, -3, .5);
  put('stone', [3, .5, .5], -7.4, 1); put('block', [3, .4, 2.4], -3.6, 1, {}, worn(.5)); put('block', [1.4, 2.2, 1.4], -.8, .6, { parent: 'x', born: 90, cut: [false, true] }); pieces('block', [1.4, .7, .7], 2, 1.6, 1, .3); pieces('stone', [.9, .5, .5], 2, 3.6, 1, .3);
  g.body('stone', 'stone', 'home', [2.4, 2.4, 2.4], [-7, 1.2, 4.4], 0, undefined, { round: true }); g.body('stone', 'stone', 'home', [3, .3, 3], [-3.4, .15, 4.6], 0, undefined, { slate: true });
  for (const [x, d] of [[6, big], [9.6, [1.4, .7, .7]]] as [number, V3][]) { g.at(-1, 'fracture', `block-${x}`, [x, d[1] / 2, 1.4]); Object.assign(g.events.at(-1)!, { crumbs: d }); }
  return g;
}
/** Timber of many sizes: posts from short to tall, a long and a short beam, decks, shields, ladders and stairs. */
function timber(o: Partial<Scenario>) {
  const g = new Show(o); [2.4, 3.2, 4.8].forEach((postHeight, i) => g.put('post', -5 + i * .9, 3, 0, { postHeight }));
  for (const [x, z] of [[-1.6, 2], [.7, 2], [-1.6, 3.2], [.7, 3.2]]) g.put('post', x, z); g.put('beam', -.45, 2, 0); g.put('beam', -.45, 3.2, 0); g.put('plank', -.45, 2.6, 0);
  g.put('plank', -3.6, 5.6, 0); g.put('beam', -3.6, 6.8, 0); g.put('beam', -.8, 6.9, 70); g.put('brace', .6, 6.2, 20); [0, 1, 2].forEach(i => g.put('merlon', 1.6 + i * .78, 5.6, 0)); g.put('merlon', 4.4, 5.6, 150);
  g.put('stairs', 3.2, 2.6, 0); g.body('ladder', undefined, 'home', [.55, 3.4, .1], [5.2, 1.6, 3], 0); g.body('ladder', undefined, 'home', [.55, 5.6, .1], [6.2, 2.7, 3], 0); g.tie('iron'); return g;
}
/** The volley cart at work, for filming: winding, loading, a volley and slewing, a slack one and one with its bows broken off. */
function volleys(o: Partial<Scenario>) {
  const g = new Show(o), work: Anim = (t, a) => { const u = ((t - 1) % 6 + 6) % 6; a[8] = u < 1.2 ? 0 : Math.min(1, (u - 1.2) / 4.2); }, id = g.engine('volley', 'home', 0, 2, 0, work); for (const t of [1, 7, 13]) g.at(t, 'fired', id, [0, 1.6, 2], FAN.bows);
  g.engine('volley', 'home', -3.4, 2, 25, (_, a) => { a[8] = 1; }); g.engine('volley', 'home', 3.4, 2, 0, (_, a) => { a[8] = 0; }); g.engine('volley', 'home', 6.8, 2, 0, (_, a) => { a[8] = 1; a[9] = 1 + LOST / QS; });
  const foe = g.engine('volley', 'raid', -7.4, 2, 0, work); for (const t of [1, 7, 13]) g.at(t, 'impact', foe, [-7.4, 1.6, 2], FAN.bows); g.engine('volley', 'raid', -11, 2, 0, (_, a) => { a[8] = 1; a[9] = 1 + LOST / QS; }); g.man('crew', 'home', .5, .2, 0); return g;
}
/** Timber being chopped, each a little further from left to right, thin and then very thick: ?gallery&scene=chops. In the front row the cuts deepen while it plays. */
function chops(o: Partial<Scenario>) {
  const g = new Show(o), first = g.make().bodies.length, hit = (n: number, at: V3, blows: number, by = 0) => { for (let i = 0; i < blows; i++) g.blows.push({ tick: 60 + i * 3, from: first + by, to: first + n, bash: false, result: 'chop', pos: at }); }, worn = (k: number): Anim => (t, a) => { a[9] = t < -.5 ? 1 : 1 - k; };
  g.man('axeman', 'raid', -11, 6, 90); g.body('unit', 'troll', 'raid', [.6, 1, .6], [-12.5, 1.6, 6], 90); let n = 2; const put = (kind: 'log' | 'board', type: 'post' | 'plank', d: V3, p: V3, f: Anim, at: V3, by = 0, yaw = 0, blows = 6) => { g.body(kind, type, 'home', d, p, yaw, f); hit(n++, at, blows, by); };
  [.12, .35, .65, .92].forEach((k, i) => {
    const x = (i - 1.5) * 3.6; put('log', 'post', [.2, 2.4, .2], [x - 1.1, 1.2, 1.6], worn(k), [x - 1.1, .35, 1.8]); put('log', 'post', [.7, 2.6, .7], [x + .4, 1.3, 1.2], worn(k), [x + .4, .5, 1.9]);
    put('board', 'plank', [3, 1.6, 1.3], [x * 1.1, .8, -3], worn(k), [x * 1.1 + .2, .9, -2.35], i === 3 ? 1 : 0); put('board', 'plank', [2.5, .14, .9], [x, .6, 4], worn(k), [x, .67, 4]);
  });
  put('board', 'plank', [1.8, 1.2, 1.2], [0, .6, 6.5], (t, a) => { a[9] = 1 - Math.max(0, Math.floor(t * 1.2)) / 13; }, [0, .8, 7.1]); return g;
}
/** Posts, beams and planks broken four ways, from left to right hewn, torn, burnt and crushed: ?gallery&scene=breaks. Behind each post its two halves lie apart. */
function breaks(o: Partial<Scenario>) {
  const g = new Show(o); HOWS.forEach((how, i) => {
    const x = (i - 1.5) * 2.7, tear: Tear = { how, side: 1.2 }, fresh = { parent: 'x', born: 90 }, lo: Partial<BodyMeta> = { ...fresh, cut: [false, true], ends: [null, tear] }, hi: Partial<BodyMeta> = { ...fresh, cut: [true, false], ends: [tear, null] };
    g.body('log', 'post', 'home', [.15, .9, .15], [x - .55, .45, 1], 0, undefined, lo); g.body('log', 'post', 'home', [.15, 1.1, .15], [x - .55, 1.6, 1], 0, undefined, hi);
    g.body('log', 'post', 'home', [.15, .7, .15], [x + .35, .35, 1], 0, undefined, lo); g.body('log', 'post', 'home', [.15, 1.3, .15], [x + .35, .15, 2.1], 0, (_, a) => tip(a, [1, 0, 0], -1.57), hi);
    g.body('board', 'plank', 'home', [.9, .14, .9], [x - .55, .4, 3.7], 0, undefined, lo); g.body('board', 'plank', 'home', [.9, .14, .9], [x + .65, .4, 3.7], 0, undefined, hi);
    g.body('board', 'plank', 'home', [.8, .2, .2], [x - .45, .3, 5], 0, undefined, lo); g.body('board', 'plank', 'home', [.8, .2, .2], [x + .5, .3, 5], 0, undefined, hi);
  });
  // the great blocks people build walls of: torn, beaten in, hewn and burnt
  const worn: Anim = (_, a) => { a[9] = .5; }; (['bend', 'crush', 'axe', 'fire'] as const).forEach((how, i) => {
    const x = (i - 1.5) * 6.4, tear: Tear = { how, side: 1.2 }, fresh = { parent: 'x', born: 90 };
    g.body('board', 'plank', 'home', [2.3, 1.6, 1.5], [x - 1.55, .8, -3], 0, worn, { ...fresh, cut: [false, true], ends: [null, tear] }); g.body('board', 'plank', 'home', [2.3, 1.6, 1.5], [x + 1.45, .8, -3], 0, worn, { ...fresh, cut: [true, false], ends: [tear, null] });
  }); return g;
}
function engines(o: Partial<Scenario>) {
  const g = new Show(o), R = 180; g.engine('catapult', 'raid', -7.4, 2.5, 0, cyc(5)); g.engine('trebuchet', 'raid', -3.2, 2, 0, cyc(6, 0.2)); g.engine('ballista', 'raid', 0.6, 3, 0, cyc(4, 0.4)); g.engine('ram', 'raid', 3.6, 2.2, 0, cyc(2.4, 0.2)); g.engine('tower', 'raid', 7.2, 2, 0, (t, a) => { a[8] = Math.min(1, Math.max(0, (t - 1) / 1.5)); }); g.engine('bastion', 'raid', 12.6, 2, 0, (t, a) => { a[8] = Math.min(1, Math.max(0, (t - 1) / 1.5)); });
  g.engine('ballista', 'home', -6.5, 7.6, 0, cyc(4)); g.engine('mangonel', 'home', -3.8, 7.6, 0, cyc(5, 0.5)); g.engine('rocks', 'home', -1.5, 7.6, 0); g.engine('rocks', 'home', 0, 7.6, 0, (_, a) => { a[8] = 0.7; }); g.engine('catapult', 'raid', 3, 7.6, R, (t, a) => { cyc(5)(t, a); a[8] = 2 + a[8] * 0.99; }); for (const [i, x] of [-8.6, -6.2, -5, -1.2].entries()) g.man('crew', 'raid', x, 3.4, i % 2 ? -90 : 90, act(11, 1.2, i * 0.3));
  // what is left when parts have broken off
  const bits = (n: number): Anim => (_, a) => { a[9] = 1 + (n * LOST) / QS; }; ([['tower', 1], ['tower', 6], ['ram', 1], ['ram', 6], ['catapult', 1], ['bastion', 1], ['bastion', 6]] as const).forEach(([t, n], i) => g.engine(t, 'raid', -8 + i * 3.6, -3.5, 0, bits(n))); return g;
}
/** A dog or a bear by itself, for filming: &only=dogwalk|dogtrot|dogrun|doggaits|dogidle|dogbite|doghurt|dogdeath and the same for the bear, with bearcharge and bearswipe. */
function wild(o: Partial<Scenario>, only: string) {
  const g = new Show(o), k = only.startsWith('bear') ? 'bear' as const : 'dog' as const, bear = k === 'bear', does = only.slice(k.length), dims: V3 = bear ? [.34, .41, .34] : [.25, .25, .25];
  const beast = (x: number, z: number, yaw: number, f?: Anim) => g.body('unit', 'warg', 'home', dims, [x, dims[0] + dims[1], z], yaw, f, { animal: k });
  const bump = (t: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
  /** Metres gone by time t at a changing speed. */
  const gone = (v: (t: number) => number) => { const d = [0]; for (let i = 0; i < 1500; i++) d.push(d[i] + v(i / 100 - 1.5) / 100); return (t: number) => { const u = Math.max(0, (t + 1.5) * 100), i = Math.min(1499, Math.floor(u)); return d[i] + (d[i + 1] - d[i]) * (u - i); }; };
  const along = (v: (t: number) => number, from: number) => { const d = gone(v); return beast(from, 2, 90, (t, a) => { a[0] += d(t); }); };
  if (does === 'walk' || does === 'hurt') { const id = along(() => bear ? 1.15 : 1.05, -7); if (does === 'hurt') g.wound(.2, id, 'armL', 'arrow'); }
  else if (does === 'trot') along(() => 2.4, -12);
  else if (does === 'run') along(() => bear ? 2.7 : 4.85, bear ? -15 : -24);
  else if (does === 'gaits') along(t => bear ? 1.2 * bump(t, 0, .7) + 1.5 * bump(t, 4, 5) - 2.7 * bump(t, 8, 8.8) : 1.1 * bump(t, 0, .5) + 1.4 * bump(t, 3, 3.6) + 2.35 * bump(t, 5.5, 6.3) - 4.85 * bump(t, 8.5, 9.2), -12);
  else if (does === 'bite' || does === 'charge' || does === 'swipe') {
    const every = (does === 'bite' ? 43 : does === 'charge' ? 44 : 72) / HZ, gap = does === 'bite' ? .98 : 1.42, v = bear ? 2.7 : 4.8, first = 2, contact = (n: number) => first + every * (.55 + n), blows = does === 'bite' ? 4 : does === 'swipe' ? 2 : 1, end = contact(blows - 1), charge = does === 'charge';
    const from = first - (charge ? 0 : .1), foe = 1, id = beast(foe - gap, 2, 90, (t, a) => { const d = Math.max(0, from - t), brake = .35; a[0] -= does === 'swipe' ? 1.2 * d : v * (d < brake ? d * d / (2 * brake) : d - brake / 2); const u = (t - first) / every; if (u > 0 && u < blows - .001 && (!charge || u < .56)) a[8] = ANIM.strike + (u % 1) * .999; });
    const prey = g.man('footman', 'raid', foe, 2, -90, (t, a) => { const s = Math.max(0, t - end), u = Math.min(1, s * s * (bear ? 5 : 2.6) + s * .8); if (s > 0) { tip(a, [1, 0, 0], -1.5 * u); a[1] -= .6 * u; a[0] += (bear ? charge ? .1 : .9 : .15) * (1 - Math.exp(-3 * s)); a[8] = 9; if (!charge || t > end + 114 / HZ) a[9] = 0; } });
    const slots = g.extra.map((_, i) => g.make().bodies.length - g.extra.length + i), blow = (t: number, result: Exchange['result'], more: Partial<Exchange> = {}) => g.blows.push({ tick: tickOf(t), from: slots[0], to: slots[1], bash: false, result, pos: [foe, .8, 2], ...more });
    for (let n = 0; n < blows; n++) { blow(first + every * n, 'windup', charge ? { bear: 'rush' } : {}); blow(contact(n), 'hit', charge ? { bear: 'rush', start: tickOf(end) } : {}); }
    if (charge) { for (const at of [72, 114]) blow(end + at / HZ, 'hit', { bear: 'maul', start: tickOf(end) }); blow(end + 126 / HZ, 'grapple', { bear: 'release', start: tickOf(end) }); }
    const fell = charge ? end + 114 / HZ : end; g.wound(fell, prey, does === 'bite' ? 'legL' : 'body', 'cut', { by: id, last: true }); g.at(fell, 'down', prey, [foe, .9, 2], 0, id);
  } else if (does === 'death') { const id = beast(0, 2, 90, (t, a) => { a[0] += Math.min(0, (t - 1.2)) * (bear ? 1.2 : 1.1); if (t > 1.2) { a[8] = 9; a[9] = 0; } }); g.wound(1.2, id, 'body', 'arrow', { last: true }); g.at(1.2, 'down', id, [0, .5, 2]); }
  else beast(0, 2, 60);
  return g;
}
function beasts(o: Partial<Scenario>, only: string | null) {
  if (only) return wild(o, only);
  const g = new Show(o);
  // Display the same articulated rigs at battle scale, clear of the crowds.
  for (const [i, type] of (['zombie','orc','troll','warg'] as const).entries()) {
    const r = type === 'troll' ? .34 : .25, h = type === 'troll' ? 1.4 : type === 'warg' ? .32 : .6;
    g.body('unit', type, 'raid', [r,h,r], [[-2.52,-1.17,.46,2.06][i], r+h, i === 3 ? 3.1 : 2.6], [16,11,-14,-43][i]);
  }
  return g;
}
/** One zombie bear. only=stand, walk, approach, attack, climb, hunt (over the wall, along the top and down after somebody) or death (one in the run, one on a wall). */
function zombears(o: Partial<Scenario>, only: string) {
  const g = new Show(o), feet = .77, face = .45, rows = 6;
  const wall = (x0: number, n: number, z = 0) => { const k = g.pieces.length; for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) g.put('stone', x0 + i * .91, z, 0, { y: .25 + j * .502 }); g.tie('mortar', g.pieces.slice(k).map(p => p.id)); };
  /** Puts down where it is at every tick, one stretch after another, the way the battle would move it. */
  const bear = (x: number, z: number, yaw: number) => {
    const path: number[][] = []; let y = 0, hp = 1; const id = g.body('unit', 'zombear', 'raid', [.34, .41, .34], [0, 0, 0], 0, (t, a) => { const q = path[Math.max(0, Math.min(path.length - 1, Math.round(t * HZ) + 90))]; a[0] = q[0]; a[1] = q[1] + feet - .41 * (1 - Math.cos(q[6])); a[2] = q[2]; a[3] = a[5] = 0; a[4] = Math.sin(q[3] / 2); a[6] = Math.cos(q[3] / 2); if (q[6]) tip(a, [1, 0, 0], q[6]); a[8] = q[4]; a[9] = q[5]; });
    const step = (code = 0, over = 0) => { path.push([x, y, z, yaw, code, hp, over]); };
    const b = {
      id, now: () => (path.length - 90) / HZ, at: () => [x, y + .7, z] as V3,
      wait(ticks: number) { while (ticks-- > 0) step(); return b; },
      run(X: number, Z: number, v = 2.35) { const to = Math.atan2(X - x, Z - z); for (;;) { const d = Math.hypot(X - x, Z - z), s = v / HZ; if (d < s) return b; x += (X - x) / d * s; z += (Z - z) / d * s; yaw += Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)) * .12; step(); } },
      blow(foe: string, last = false) {
        const from = path.length, slot = (who: string) => g.extra.findIndex(q => q.b.id === who), put = (tick: number, result: Exchange['result']) => { g.blows.push({ tick, from: slot(id), to: slot(foe), bash: false, result, pos: [x + Math.sin(yaw), .8, z + Math.cos(yaw)] }); };
        put(from, 'windup'); for (let i = 0; i < 62; i++) step(i < 34 || !last ? ANIM.strike + i / 62 : 0); const at = from + 34; put(at, 'hit'); g.wounds.push({ tick: at, id: foe, part: last ? 'body' : 'armL', how: 'cut', by: id, yaw /* they all stand facing it at yaw 0 */, pitch: 0, last: last || undefined }); if (last) g.events.push({ tick: at, type: 'down', id: foe, other: id, contacts: [], observed: 'down', pos: [x + Math.sin(yaw), .9, z + Math.cos(yaw)], power: 1500 }); return b;
      },
      climb(claws: Climb, stop = Infinity) {
        g.events.push({ tick: path.length, type: 'climb', id, contacts: [], observed: 'climb', pos: [x, y, z], claws }); const { via, legs } = claws; let gone = 0;
        for (let k = 0; k < legs.length; k++) { const a = via[k], e = via[k + 1], long = Math.hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]); let d = 0; while (d < long && gone < stop) { const s = pull(legs[k], d, long - d, 9.81) / HZ; d += s; gone += s; const u = Math.min(1, d / long); x = a[0] + (e[0] - a[0]) * u; y = a[1] + (e[1] - a[1]) * u; z = a[2] + (e[2] - a[2]) * u; yaw += Math.atan2(Math.sin(claws.yaw - yaw), Math.cos(claws.yaw - yaw)) * .2; step(ANIM.climb + .5); } }
        return b;
      },
      die(drop = false) {
        hp = 0; const at = path.length; g.wounds.push({ tick: at, id, part: 'body', how: 'bolt', by: '', yaw: 0, pitch: -.2, last: true }); g.events.push({ tick: at, type: 'down', id, contacts: [], observed: 'down', pos: b.at(), power: 1500 });
        let v = 0, over = 0, go = drop ? .5 : 1.6; for (let i = 0; i < 600; i++) { if (y > 0) { v -= 9.81 / HZ; y = Math.max(0, y + v / HZ); over = Math.min(1.2, over + .02); z += .9 / HZ; } else { z += (drop ? 1 : -1) * go / HZ; go *= .93; over += (1.5 - over) * .06; } step(9, drop ? -over : 0); } return b;
      },
    }; return b;
  };
  const top = rows * .502, over = (x: number, from: number, down = true): Climb => ({ via: [[x, 0, from], [x, 0, face + HANG], [x, top, face + HANG], [x, top, .25], ...(down ? [[x, top, -.25], [x, top, -face - HANG], [x, 0, -face - HANG], [x, 0, -1.2]] as V3[] : [])], legs: down ? ['to', 'up', 'over', 'top', 'off', 'down', 'away'] : ['to', 'up', 'over'], yaw: Math.PI });
  const fall = (from: () => number, z0: number, dir: number): Anim => (t, a) => { const s = Math.max(0, t - from()), u = Math.min(1, s * s * 5 + s * .8); a[2] = z0 + dir * .9 * (1 - Math.exp(-3 * s)); if (s > 0) { tip(a, [1, 0, 0], 1.5 * u * dir); a[1] -= .6 * u; a[8] = 9; a[9] = 0; } };
  if (only === 'attack') {
    // he holds his mark until the last one: how a blow drives him back and how he steps up again is drawn, see driven() in mauled.ts
    let end = 0; const b = bear(0, 6, Math.PI), foe = g.man('guard', 'home', 0, 0, 0, fall(() => end, 0, -1));
    b.run(0, 2.2).run(0, 1.7, 1.5); for (let i = 0; i < 4; i++) { b.blow(foe, i === 3); if (i < 3) b.wait(20); } end = b.now() - 28 / HZ; b.wait(300);
  } else if (only === 'climb') {
    wall(-2.7, 7); const b = bear(0, 6, Math.PI); b.run(0, 1.1).climb(over(0, 1.1)).run(0, -7).wait(200);
  } else if (only === 'hunt') {
    let end = 0; wall(-4.5, 10); const b = bear(-3, 5, Math.PI), foe = g.man('mason', 'home', 3.4, -4.4, 0, fall(() => end, -4.4, -1)); b.run(-3, 1.1).climb(over(-3, 1.1, false)); b.run(1.6, .1, 1.46);
    b.climb({ via: [[1.6, top, .1], [1.6, top, -face - HANG], [1.6, 0, -face - HANG], [1.6, 0, -1.2]], legs: ['off', 'down', 'away'], yaw: Math.PI }).run(2.8, -3.1).blow(foe, true); end = b.now() - 28 / HZ; b.wait(300);
  } else if (only === 'death') {
    bear(-3, 9, Math.PI).run(-3, .6).die(); wall(1, 5); bear(2.8, 8, Math.PI).run(2.8, 1.1).climb(over(2.8, 1.1), HEAVE * 3.6).die(true);
  } else if (only === 'stand') bear(0, 0, Math.PI).wait(600);
  else if (only === 'walk') bear(-6, 1, Math.PI / 2).run(6, 1, 1.2).wait(200);
  else bear(-4, 11, Math.PI).run(-4, 5).run(1.5, 1).wait(300);
  const first = g.make().bodies.length - g.extra.length; for (const e of g.blows) { e.from += first; e.to += first; }
  return g;
}
/** Every clip of the golem side by side, the last one falling. The front row is hurt more from left to right. */
function golems(o: Partial<Scenario>) {
  const g = new Show(o), d: V3 = [.62, 1.73, .62], put = (x: number, z: number, f?: Anim) => g.body('unit', 'golem', 'raid', d, [x, 2.35, z], 0, f);
  ([['awaken', 6], ['strike', 3.4], ['stagger', 2.4], ['quake', 5.6]] as const).forEach(([k, T], i) => put(-8 + i * 4, -1, (t, a) => { const s = ((t % T) + T) % T * HZ / ACT[k]; a[8] = s < 1 ? GOLEM_POSE[k] + s * .99 : 0; }));
  put(8, -4, (t, a) => { a[2] += ((t * 1.2) % 8 + 8) % 8; }); const id = put(12, -1, (t, a) => { if (t > 1) { a[8] = 9; a[9] = 0; } }); g.at(1, 'down', id, [12, 1, -1]); g.at(3, 'slam', id, [12, 0, .6], .7);
  for (const t of [1.33, 6.93]) g.at(t + 1.06, 'slam', 'golem-4', [4, 0, 1], 1);
  for (let i = 0; i < 4; i++) put(-6 + i * 4, 15, (_, a) => { a[9] = 1 - i * .3; }); g.man('guard', 'home', 10, 0, 0); return g;
}
function people(o: Partial<Scenario>) {
  const g = new Show(o), types = [...RAID.map(t => [t, 'raid'] as const), ...UNIT_KINDS.map(t => [t, 'home'] as const)]; types.forEach(([t, s], i) => { for (let c = 0; c < 13; c++) { const x = -8.4 + c * 1.4, z = -0.4 + i * 1.15; g.man(t, s, x, z, 0, c === 0 ? walk(0, 1, 0.8, i * 0.1) : c === 9 ? (time, a) => { const u = Math.min(1, Math.max(0, (time + 0.5) * 1.5)); tip(a, [1, 0, 0], -1.5 * u); a[1] -= 0.6 * u; a[8] = 9; } : c === 5 ? (time, a) => { act(5, 3)(time, a); a[7] = ((time / 3) % 1 + 1) % 1; } : act(c, 1.1 + c * 0.05, i * 0.13)); } }); return g;
}
/** Every wound on every kind of person. Columns: standing, walking, then what happens when it was the last one. */
function wounds(o: Partial<Scenario>) {
  const g = new Show(o), types = ['shield', 'footman', 'axeman', 'bowman', 'archer', 'guard', 'mason'] as const, set: [Wound['part'], Harm][][] = [[['shield', 'arrow'], ['shield', 'arrow'], ['shield', 'arrow']], [['legR', 'arrow']], [['legL', 'cut'], ['armL', 'arrow']], [['armR', 'cut']], [['body', 'arrow'], ['body', 'arrow'], ['legL', 'arrow']], [['head', 'arrow']], [['armR', 'burn'], ['legR', 'spike']]], ends: [Wound['part'], Harm][] = [['armR', 'cut'], ['head', 'cut'], ['legL', 'bolt'], ['body', 'arrow']];
  types.forEach((t, i) => { const z = -0.4 + i * 1.5, side = i < 4 ? 'raid' as const : 'home' as const; set.forEach((l, c) => { const id = g.man(t, side, -8 + c * 1.5, z, 0, c === 1 || c === 2 || c === 3 ? walk(0, 1, 1, i * 0.1) : undefined); l.forEach(([p, h]) => g.wound(-1, id, p, h)); });
    ends.forEach(([p, h], c) => { const id = g.man(t, side, 3 + c * 1.7, z, 0, (time, a) => { const u = Math.min(1, Math.max(0, (time - 1) * 1.8)); tip(a, [1, 0, 0], -1.5 * u); a[1] -= 0.6 * u; if (u > 0) { a[8] = 9; a[9] = 0; } }); g.wound(0.2, id, 'body', 'arrow'); g.wound(1, id, p, h, { last: true }); }); }); return g;
}
function traps(o: Partial<Scenario>, only: string | null) {
  const g = new Show(o);
  if (only === 'fall') { // two raiders walk onto a pit, one a second after the other, and lie the way the simulator leaves them
    const pit = g.put('pit', 0, 3, 0, {}, (t, a) => { a[8] = t < 1.5 ? 0 : t < 3 ? .5 : 1; });
    [1.5, 3].forEach((when, i) => {
      const id = g.man(i ? 'axeman' : 'footman', 'raid', 0, 3 + when * 1.3, 180, (t, a) => { const s = t - when; a[2] = 3 - 1.3 * Math.min(0, s); if (s <= 0) return; a[1] = Math.max(-.53, .87 - .5 * s - 4.9 * s * s); tip(a, i ? [-1, 0, .3] : [1, 0, .25], .75 * Math.min(1, s * 2)); a[8] = 9; a[9] = 0; });
      g.at(when, 'trap', pit.id, [0, 0, 3], 1500, id); g.wound(when, id, 'body', 'blow', { by: pit.id, last: true }); g.at(when, 'down', id, [0, .9, 3], 0, pit.id); g.events.at(-1)!.inferred = 'Fell into the covered pit';
    }); return g;
  }
  (['caltrops', 'pit', 'snare', 'oil', 'logroll', 'sand'] as Kind[]).filter(k => k in SPEC).forEach((k, i) => { g.put(k, -7 + i * 2.8, 3); g.put(k, -7 + i * 2.8, 7, 0, {}, (t, a) => { a[8] = k === 'oil' ? (t < 6 ? 2.95 : 1) : k === 'sand' ? Math.min(1, t / 6) : 1; }); }); return g;
}
/** The buildings: finished with people at work, half built, worn and burning, or 25 of them for the frame rate test. */
function village(o: Partial<Scenario>, state: string | null) {
  const g = new Show(o), up = (p: number, busy = 0.8, hp = 1): Anim => (_, a) => { a[7] = busy; a[8] = p; a[9] = hp; };
  if (state === 'many') { for (let i = 0; i < +(new URLSearchParams(location.search).get('n') ?? 25); i++) g.put(BUILDINGS[i % BUILDINGS.length], -8 + (i % 5) * 4, -5 + Math.floor(i / 5) * 3.6, 0, {}, up(1)); return g; }
  if (state) { BUILDINGS.forEach((k, i) => [0, 1].forEach(j => g.put(k, -15.2 + i * 3.8, 1 + j * 4.4, 0, {}, state === 'build' ? up(j ? 0.75 : 0.35, 0) : j ? up(2.999, 0.4, 0.45) : up(1, 0.4, 0.3)))); return g; }
  const spots: [number, number, number][] = [[-5.2, 0.4, 20], [-1.6, -0.6, 0], [2.2, -0.4, 0], [6.4, 0.2, -15], [-4.4, 4.8, 15], [0, 4.6, 0], [4.2, 4.8, -15], [8.6, 4.6, 0], [-8.6, 4.6, 10]]; (['house', 'study', 'store', 'healer', 'lumber', 'farm', 'quarry', 'pile', 'barracks'] as Kind[]).forEach((k, i) => g.put(k, spots[i][0], spots[i][1], spots[i][2], {}, up(1, k === 'pile' ? (3 * 25 + 2 * 5 + 4) / 124 : 0.8)));
  const v = (x: number, z: number, yaw: number, f?: Anim) => g.man('villager', 'home', x, z, yaw, f); v(-5.4, 6.5, 170, act(14, 1)); v(-3.1, 6.2, -150, act(14, 1.1, 0.4)); v(-0.5, 4.2, 160, act(14, 1.2, 0.2)); v(0.9, 5.4, -20, act(7, 1)); v(3.1, 6.6, 150, act(14, 1, 0.6)); v(5.5, 6.4, -130, act(7, 0.9, 0.3)); v(-3.4, 2.4, 80, walk(1, 0.1, 6, 0.1, 6)); v(2.2, 2.4, -90, walk(-1, 0, 4, 0.5)); v(6.6, 2.2, 10); return g;
}
/** The four people of the Long Siege beside a guard and a footman. Rows are people, columns are poses. */
function folk(o: Partial<Scenario>) {
  const g = new Show(o), rows = [['villager', 'home'], ['villager', 'home'], ['crossbow', 'home'], ['knight', 'home'], ['torch', 'raid'], ['guard', 'home'], ['footman', 'raid'], ['archer','home'], ['mason','home'], ['shield','raid'], ['axeman','raid']] as const, row = new URLSearchParams(location.search).get('row');
  if (row) { const [t, s] = rows[+row], n = 8; for (let j = 0; j < n; j++) g.man(t, s, -5.6 + j * 1.6, 3, 0, undefined); for (let j = 0; j < n; j++) g.man(t, s, -5.6 + j * 1.6, 0.6, 0, (_, a) => { a[8] = (t === 'crossbow' ? 2 : t === 'villager' ? 14 : 1) + j / n; }); return g; }
  rows.slice(0, 7).forEach(([t, s], i) => ['stand', 'walk', 1, 2, 14, 7, 6, 12, 4, 'hurt', 'down', 13].forEach((c, j) => { const id = g.man(t, s, -7.7 + j * 1.4, -0.4 + i * 1.5, 0, c === 'walk' ? walk(0, 1, 0.9, i * 0.1) : c === 'down' ? (time, a) => { const u = Math.min(1, Math.max(0, (time + 0.5) * 1.5)); tip(a, [1, 0, 0], -1.5 * u); a[1] -= 0.6 * u; a[8] = 9; } : typeof c === 'number' ? act(c, c === 2 ? 3.2 : 1.1, i * 0.13) : undefined); if (c === 'hurt') { g.wound(-1, id, 'armL', 'arrow'); g.wound(-1, id, 'body', 'arrow'); g.wound(-1, id, 'legR', 'cut'); g.wound(-1, id, 'head', 'cut'); } })); return g;
}
/** A finished castle under attack from everything at once. n grows it for the frame rate test. */
function castle(o: Partial<Scenario>, load = false) {
  const moat: Rect = { x0: -7.5, x1: 7.5, z0: 4.1, z1: 6.1 }, side: Scenario['terrain'] = [{ c: [-6.7, 2.2, -6], h: [3.3, 2.2, 4] }, { c: [6.7, 2.2, -6], h: [3.3, 2.2, 4] }], g = new Show({ ...o, terrain: side, moats: [moat], duration: 12 }), W = (kind: Kind, x: number, z: number, yaw = 0) => g.put(kind, x, z, yaw), s0 = g.pieces.length;
  for (let j = 0; j < (load ? 9 : 4); j++) for (let i = 0; i < 12; i++) { const x = -5.46 + i * 0.91 + (j % 2 ? 0.0 : 0); if (Math.abs(x) < 1.5) continue; W('stone', x, 2.6); if (load) { W('stone', x, 0.2); W('stone', x, 1.4); } }
  W('gate', 0, 2.6); g.tie('mortar', g.pieces.slice(s0).map(p => p.id)); const s1 = g.pieces.length; for (const sx of [-1, 1]) for (const z of [-0.2, 1.75]) for (const x of [3.1, 5.2]) W('post', sx * x, z); for (const sx of [-1, 1]) for (const z of [-0.2, 1.75]) W('beam', sx * 4.15, z); for (const sx of [-1, 1]) for (const x of [3.6, 4.5]) W('plank', sx * x, 0.8, 90); if (load) for (let i = 0; i < 180; i++) W(i % 3 ? 'post' : 'beam', -8 + (i % 18) * 0.94, 7.2 + Math.floor(i / 18) * 0.5); g.tie('rope', g.pieces.slice(s1).map(p => p.id)); W('caltrops', -3, 7.4); W('snare', 2.4, 7.6);
  const near = g.pieces.filter(p => p.kind === 'beam' || p.kind === 'plank'); near.slice(0, load ? 12 : 2).forEach(p => g.anim.set(p.id, burn())); const bh = SPEC.bridge.size[2] / 2; void bh; g.put('bridge', 0, 5.1, 0, { y: 0.1 });
  const y = (x: number, z: number) => surfaceAt(x, z, g.pieces, g.s.terrain); for (const [i, x] of [-4.6, -3.6, 3.6, 4.6].entries()) g.man('archer', 'home', x, 0.8, 0, act(2, 1.9, i * 0.27), y(x, 0.8)); for (const x of [-1, 1]) g.man('guard', 'home', x, 1.2, 0, act(8, 2)); g.man('mason', 'home', 2, 1.5, 60, act(7, 0.9)); g.man('guard', 'home', 1.2, -4, 0);
  const n = load ? 37 : 15; for (let i = 0; i < n; i++) { const t = RAID[i % 7]; g.man(t, 'raid', -6 + hash(i, 1) * 12, 11 + hash(i, 2) * 3, 180, i % 5 === 3 ? act(8, 2) : t === 'bowman' ? act(2, 2, i * 0.2) : walk(hash(i, 4) - 0.5, -3, 4, hash(i, 3))); }
  g.engine('catapult', 'raid', -7.4, 12.6, 180, cyc(5, 0.5)); g.engine('trebuchet', 'raid', 7, 14.6, 180, cyc(6)); g.engine('ram', 'raid', 0.1, 8.6, 180, cyc(2.4)); g.engine('tower', 'raid', -4.4, 8.4, 180); g.engine('ballista', 'raid', 4.4, 12, 180, cyc(4)); const b: V3 = [-5, 2.2, 12], v = ballistic(b, [3.6, 1.8, 2.6], 1.6);
  g.body('boulder', undefined, 'raid', [0.38, 0.38, 0.38], b, 0, (t, a) => { const u = Math.min(1.6, Math.max(0, t - 1.4)); for (let i = 0; i < 3; i++) a[i] += v[i] * u - (i === 1 ? 4.905 * u * u : 0); tip(a, [1, 0, 0], -u * 4); if (t > 3) { a[1] = Math.max(0.38, a[1] - (t - 3) ** 2 * 4); a[2] += Math.min(0.7, t - 3); } }, { born: 170 }); g.at(3, 'fracture', g.pieces[40].id, [3.6, 1.8, 2.7]); g.at(3.05, 'release', g.pieces[39].id, [3.2, 1.6, 2.8]); for (let i = 0; i < 6; i++) g.at(1 + i * 1.1, 'chop', 'axeman-9', [-2.6, 1, 2.9], 900, g.pieces[2].id); g.at(2.2, 'splash', 'footman-2', [2.4, -0.3, 5.2]); g.at(2.6, 'fired', 'catapult', [-7.4, 1, 12.6]);
  for (let i = 0; i < 26; i++) { const x = [-4.6, -3.6, 3.6, 4.6][i % 4], e = i % 3 === 2; g.arrow(0.2 + i * 0.37, e ? [x * 0.7, 1.4, 11] : [x, 3.3, 0.9], e ? [x, 1.2 + hash(i, 1), 2.9] : [x * hash(i, 2) * 1.4, 0.05, 9 + hash(i, 3) * 3], e ? 'raid' : 'home', e && i % 2 === 0); } g.aims.push({ tick: 60, id: 'catapult-1', fireAt: tickOf(2.6), from: [-7, 2, 12], target: [3.4, 0.08, 1.4], flight: 1.9, side: 'raid' }); return g;
}
/** One of the Host doing one thing from t=1 on, facing +Z: move=idle|walk|hit|fall|rise|death or the name of an act in ANIM (strike, throw, wall ...). v= is m/s for walk, the seconds of an act otherwise. */
function infernalMove(g: Show, kind: InfernalKind, move: string, v: number) {
  const { r, hh } = bodyShape(kind), up = r + hh, code = ANIM[move as keyof typeof ANIM] as number | undefined, T = v || 1.6, ease = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
  const id = g.body('unit', kind, 'raid', [r, hh, r], [0, up, move === 'walk' ? -4 : 0], 0, (t, a) => {
    const lie = move === 'fall' || move === 'death' ? ease((t - 1) / .6) : move === 'rise' ? 1 - ease((t - 1) / .7) : 0;
    if (move === 'walk') a[2] += Math.max(0, t) * (v || 1.4);
    else if (code !== undefined && move !== 'move' && t >= 1) a[8] = code + ((t - 1) / T % 1) * .999;
    if (move === 'death' && t >= 1) a[8] = ANIM.down;
    if (lie) { tip(a, [1, 0, 0], lie * Math.PI / 2); a[1] = r + hh * Math.cos(lie * Math.PI / 2); a[2] += hh * Math.sin(lie * Math.PI / 2); }
  });
  const at = (t: number, state: 'fallen' | 'recovering' | 'down' | 'seek') => g.notes.push({ tick: tickOf(t), id, state, reason: '', route: null }), p: V3 = [0, up, 0];
  if (move === 'fall') { at(1, 'fallen'); g.at(1, 'fall', id, p); }
  if (move === 'rise') { at(0, 'fallen'); g.at(0, 'fall', id, p); at(1, 'recovering'); at(1.7, 'seek'); g.at(1.7, 'recover', id, p); }
  if (move === 'death') { at(1, 'down'); g.at(1, 'down', id, p); }
  if (move === 'hit') g.at(1, 'hurt', id, p);
  return g;
}
/** A scale check for the Host. Keep shorter figures in front of the belfry. */
function infernal(o: Partial<Scenario>, only: string | null, move?: string | null, how?: string | null) {
  const g = new Show(o);
  if (move && only && isInfernalKind(only)) return infernalMove(g, only, move, +(how ?? 0));
  const lineup: [InfernalKind, number, number][] = only && isInfernalKind(only) ? [[only,0,0]] : [
    ['pitLord',-4.7,-2.7], ['infernalGolem',0,-3.6], ['gargoyle',4.2,-2.8],
    ['succubus',-5.2,.45], ['chainFiend',-2.8,.1], ['soulReaper',1.99,-.4], ['hellsmith',4.6,.37],
    ['imp',-1.69,1.97], ['hellhound',.13,1.65], ['cinderborn',2.9,2.18],
  ];
  for(const [kind,x,z] of lineup){
    const {r,hh}=bodyShape(kind);
    const id=g.body('unit',kind,'raid',[r,hh,r],[x,r+hh+(kind==='gargoyle'?2.2:0),z],kind==='hellhound'?-52:-x*4,(t,a)=>{
      if(kind==='gargoyle')a[8]=ANIM.wall;
      else if(t>3 && t<4.5)a[8]=(kind==='infernalGolem'?ANIM.throw:kind==='succubus'?ANIM.shoot:ANIM.strike)+(t-3)/1.5;
    });
    if(kind==='soulReaper')g.events.push({tick:0,type:'infernal',infernal:'soul',id,pos:[x,0,z],power:3,contacts:[],observed:'Three souls'});
  }
  return g;
}
function Cam({ cam }: { cam: number[] }) { const { camera } = useThree(); useEffect(() => { camera.position.set(cam[0], cam[1], cam[2]); }, [camera, cam]); const mine = useRef<{ update(): void }>(null); useFrame(() => { if (live.orbit && live.orbit !== mine.current as unknown) live.orbit.enabled = false; mine.current?.update(); }, -1.5); /* the yard's own controls would turn the camera back just before it is worked out what is in the picture */ return <OrbitControls ref={mine as never} makeDefault target={[cam[3], cam[4], cam[5]]} maxPolarAngle={1.56} />; }
/** Frame times over the last 240 frames, on window.lbFps. */
function Meter() { const t = useMemo(() => new Float32Array(240), []), n = useMemo(() => ({ i: 0, last: 0 }), []); useFrame(({ gl }) => { const now = performance.now(); if (n.last) t[n.i++ % 240] = now - n.last; n.last = now; if (n.i > 240 && n.i % 60 === 0) { const s = [...t].sort((a, b) => a - b); Object.assign(window, { lbFps: { avg: 1000 / (s.reduce((a, b) => a + b, 0) / 240), p95: s[228], pieces: useGame.getState().bp.pieces.length, people: useGame.getState().rec?.bodies.filter(b => b.kind === 'unit').length, calls: gl.info.render.calls, tris: gl.info.render.triangles } }); } }); return null; }
const VIEWS: Record<string, number[]> = { infernal: [0,4.1,14.6,0,2.49,0], earth: [0, 5, 13, 0, 0, 2.5], fighters: [3, 1.7, 3, 0, .95, 0], units: [5, 2.4, 4, 0, 1, .6], torn: [7, 2.6, 4, 0, 1, 2], zombear: [6.5, 2.6, 6, 0, 1.2, 0], golem: [0, 6, 19, 1, 1.8, 0], dornak: [1, 3, 12, 0, 1.4, 2], beasts: [.15, 1.92, 9.3, 0, 1.54, 2.56], wild: [0, 1.5, 7, 0, .5, 2], breaks: [0, 3, 8, 0, .8, 2.4], pieces: [0, 9, 17, 0, 0.5, 4.4], masonry: [0, 3.4, 12.5, 0, 0.9, 4], chops: [0, 4, 10, 0, .8, 0], stones: [0, 5, 9, 0, .8, -1], timber: [0, 3.4, 12.5, 0, 0.9, 4], engines: [0, 8, 17, 0, 1, 4], crew: [-4, 2.4, -3, 0, 1, 1.4], volleys: [-3.5, 4, 9, 0, 1, 2], people: [0, 8, 15.5, 0, 0.4, 5], traps: [0, 8, 14, 0, 0, 5], wounds: [0, 8, 15, 0, 0.4, 4.5], gore: [0, 7, 17, 0, 0.4, 3], village: [0, 9, 16, 0, 0.6, 3], folk: [0, 8, 15, 0, 0.4, 4.5] };
export default function Gallery() {
  const q = useMemo(() => new URLSearchParams(location.search), []), kind = q.get('scene') ?? 'castle', rec = useMemo(() => { const weather: Weather = { sky: (q.get('sky') ?? 'day') as Weather['sky'], rain: +(q.get('rain') ?? 0), wind: [+(q.get('wind') ?? 3), 1] }, o: Partial<Scenario> = q.get('land') === 'ice' ? { weather, land: 'ice', snow: true } : { weather }; return (kind === 'infernal' ? infernal(o, q.get('only'), q.get('move'), q.get('v')) : kind === 'breaks' ? breaks(o) : kind === 'pieces' ? pieces(o) : kind === 'masonry' ? masonry(o) : kind === 'chops' ? chops(o) : kind === 'stones' ? stones(o) : kind === 'timber' ? timber(o) : kind === 'engines' ? engines(o) : kind === 'volleys' ? volleys(o) : kind === 'crew' ? crewScene(new Show(o), q.get('only') ?? 'catapult') : kind === 'golem' ? (q.has('only') ? golemScene(new Show(o), q.get('only')!) : golems(o)) : kind === 'earth' ? earthScene(new Show(o)) : kind === 'units' ? reinforceScene(new Show(o), q.get('only') ?? 'pikes') : kind === 'fighters' ? fighterScene(new Show(o), q.get('only') ?? 'axeman-stand') : kind === 'dornak' ? dornakScene(new Show(o), q.get('only') ?? 'approach') : kind === 'torn' ? limbScene(new Show(o), q.get('only') ?? 'trollarm') : kind === 'zombear' ? zombears(o, q.get('only') ?? 'approach') : kind === 'beasts' ? beasts(o, q.get('only')) : kind === 'people' ? people(o) : kind === 'wounds' ? wounds(o) : kind === 'gore' ? goreScene(new Show(o), q.get('only')) : kind === 'traps' ? traps(o, q.get('only')) : kind === 'village' ? village(o, q.get('state')) : kind === 'folk' ? folk(o) : castle(o, kind === 'load')).make(kind === 'crew' ? 40 : undefined); }, [q, kind]);
  useEffect(() => { player.cursor = q.has('t') ? tickOf(+q.get('t')!) : 0; player.jumped++; useGame.setState({ screen: 'play', phase: 'review', rec, bp: rec.blueprint, sel: q.get('sel'), playing: !q.has('t'), quality: q.get('q') === 'low' ? 'low' : q.get('q') === 'medium' ? 'medium' : 'high', isolate: q.has('isolate'), cinema: q.has('cinema'), overlay: q.has('load'), gore: q.has('gore') }); Object.assign(window, { lb: { useGame, player } }); const loop = setInterval(() => { const g = useGame.getState(); if (!q.has('t') && !g.playing && !g.cinema) { player.cursor = 60; player.jumped++; g.set({ playing: true }); } }, 200); return () => clearInterval(loop); }, [rec, q]);
  const cam = q.has('cam') ? q.get('cam')!.split(',').map(Number) : VIEWS[kind === 'beasts' && q.has('only') ? 'wild' : kind]; return <main className="h-dvh w-full relative overflow-hidden"><Scene scenario={rec.scenario}><Meter />{cam && <Cam cam={cam} />}</Scene></main>;
}
