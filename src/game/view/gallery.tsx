'use client';
// ?gallery shows every body and state from a made-up recording, without the simulator.
// Options: row=0..10 (folk: one kind through one swing), scene=pieces|engines|people|folk|beasts|gore|golem|dornak|zombear|torn|village|traps|castle|load, only= (gore, golem: armshot|mangonel|trap|crawl|death, dornak: approach|attack|unloading|leaving|death, zombear: approach|attack|climb|hunt|death), state=build|worn|many (village, n of them), sky, rain, wind, t (seconds, frozen), cam=x,y,z,tx,ty,tz, q=low, sel=id, isolate, cinema.
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { ENGINE, HZ, LOST, QP, QQ, QS, SAMPLE, STRIDE, tickOf, type BodyMeta, type EngineType, type SimEvent } from './types.ts';
import { SPEC, UNIT_KINDS, archPieces, autoFasten, restY, surfaceAt, BUILDINGS, type Blueprint, type Kind, type Piece, type Rect, type Scenario, type V3, type Weather } from '../../sim/model.ts';
import { ballistic, hash } from '../../sim/math.ts';
import { SCENARIOS } from '../../sim/scenarios.ts';
import { ANIM, type Exchange, type Shot } from '../../sim/tune.ts';
import { newRecording, type Recording } from '../recording.ts';
import { player, useGame } from '../store.ts';
import Scene from '../Scene.tsx';
import type { Harm, Wound } from '../../sim/wounds.ts';
import { stillThings } from './painter.ts';
import { fateOf, type Fate } from './gore.ts';
import { HANG, HEAVE, pull, type Climb } from '../../sim/zombear.ts';
import { ACT, CONTACT, CRAWL, GOLEM_POSE, HANGS, HAUL, PLANT, type Act } from '../../sim/golem.ts';
import type { Limb } from '../../sim/wounds.ts';
import { dornakScene } from './dornakScene.ts';
import { limbScene } from './limbScene.ts';
import { topple } from './wallFall.ts';

type Anim = (t: number, a: number[]) => void; // a is px py pz qx qy qz qw load aux hp
const LENGTH = 14, RAID = ['footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'crew'] as const;
export class Show {
  pieces: Piece[] = []; ties: Blueprint['fastenings'] = []; extra: { b: BodyMeta; a: number[]; f?: Anim }[] = []; anim = new Map<string, Anim>(); events: SimEvent[] = []; shots: Shot[] = []; aims: Recording['aims'] = []; s: Scenario; n = 0;
  constructor(over: Partial<Scenario>) { this.s = { ...SCENARIOS.sandbox, id: 'gallery', terrain: [], groups: [], impacts: [], ...over }; }
  put(kind: Kind, x: number, z: number, yaw = 0, o: Partial<Piece> = {}, f?: Anim) { const p: Piece = { id: `${kind}-${++this.n}`, kind, x, y: 0, z, yaw, ...o }; if (o.y === undefined) p.y = restY(p, this.pieces, this.s.terrain); this.pieces.push(p); if (f) this.anim.set(p.id, f); return p; }
  arch(x: number, y: number, z: number, yaw = 0) { const a = archPieces(x, y, z, yaw, this.n + 1); this.n += 7; this.pieces.push(...a); return a; }
  tie(kind: 'rope' | 'iron' | 'mortar', ids = this.pieces.map(p => p.id)) { this.ties.push(...autoFasten(ids, this.pieces, this.ties, this.s.terrain, kind).map(f => ({ ...f, id: `f-${++this.n}` }))); }
  body(kind: BodyMeta['kind'], type: BodyMeta['type'], side: 'home' | 'raid', dims: V3, p: V3, yaw: number, f?: Anim, more: Partial<BodyMeta> = {}) { const y = (yaw * Math.PI) / 360, id = `${type ?? kind}-${++this.n}`; this.extra.push({ b: { slot: 0, id, parent: null, kind, dims, born: 0, died: Infinity, frame: false, cut: [false, false], type, side, ...more }, a: [...p, 0, Math.sin(y), 0, Math.cos(y), 0, 0, 1], f }); return id; }
  man(type: BodyMeta['type'], side: 'home' | 'raid', x: number, z: number, yaw: number, f?: Anim, y = 0) { return this.body('unit', type, side, [0.27, 0.6, 0.27], [x, y + 0.87, z], yaw, f); }
  engine(type: EngineType, side: 'home' | 'raid', x: number, z: number, yaw: number, f?: Anim) { const d = ENGINE[type].dims; return this.body('engine', type, side, d, [x, d[1] / 2, z], yaw, f); }
  at(t: number, type: SimEvent['type'], id: string, pos: V3, power = 1500, other?: string) { this.events.push({ tick: tickOf(t), type, id, other, contacts: [], observed: type, pos, power }); }
  arrow(t: number, from: V3, to: V3, side: 'home' | 'raid', fire = false, hit: string | null = 'x') { const T = Math.hypot(to[0] - from[0], to[2] - from[2]) / 24 + 0.15, g = -9.8, v = ballistic(from, to, T); this.shots.push({ id: this.shots.length + 1, by: '', side, born: tickOf(t), end: tickOf(t + T), from, vel: v, acc: [0, g, 0], fire, hit }); }
  wounds: Wound[] = []; blows: Exchange[] = [];
  wound(t: number, id: string, part: Wound['part'], how: Harm, o: Partial<Wound> = {}) { this.wounds.push({ tick: tickOf(t), id, part, how, by: '', yaw: Math.PI + (hash(this.wounds.length, 1) - 0.5), pitch: -0.15, ...o }); }
  make(): Recording {
    const bp: Blueprint = { version: 2, scenario: 'gallery', scenarioVersion: 1, seed: 1, pieces: this.pieces, fastenings: this.ties, units: [], rubble: [] } as Blueprint, r = newRecording(1, bp, this.s), all = [...stillThings(bp, { ...this.s, engines: undefined }).map(x => ({ b: x.meta, a: [...x.pose], f: this.anim.get(x.meta.id) })), ...this.extra];
    r.bodies = all.map((x, i) => ({ ...x.b, slot: i })); const w = new Array<number>(10);
    for (let k = 0; k <= (LENGTH * HZ) / SAMPLE; k++) { const tick = k * SAMPLE, t = (tick - 90) / HZ, xf = new Int16Array(all.length * STRIDE); all.forEach((x, i) => { for (let j = 0; j < 10; j++) w[j] = x.a[j]; x.f?.(t, w); for (let j = 0; j < 10; j++) xf[i * STRIDE + j] = Math.round(w[j] * (j < 3 ? QP : j < 7 ? QQ : j === 8 && x.b.kind === 'unit' ? QS / 2 : QS)); }); r.frames.push({ tick, n: all.length, xf }); }
    for (const e of this.blows) (r.frames[Math.ceil(e.tick / SAMPLE)].exchanges ??= []).push(e);
    r.events = this.events.sort((a, b) => a.tick - b.tick); r.shots = this.shots; r.wounds = this.wounds.sort((a, b) => a.tick - b.tick); r.aims = this.aims; r.ended = true; return r;
  }
}
const cyc = (T: number, o = 0): Anim => (t, a) => { const u = ((t / T + o) % 1 + 1) % 1; a[8] = Math.max(0, u < 0.78 ? Math.min(1, u / 0.7) : u < 0.83 ? 1 - (u - 0.78) / 0.05 : 0); };
export const act = (code: number, T = 1.1, o = 0): Anim => (t, a) => { a[8] = code + Math.min(0.999, (((t / T + o) % 1) + 1) % 1) * 0.999; };
const walk = (dx: number, dz: number, len: number, o = 0, code = 0): Anim => (t, a) => { const L = Math.hypot(dx, dz), s = (((t * 2.1 + o * len) % len) + len) % len; a[0] += (dx / L) * s; a[2] += (dz / L) * s; a[8] = code; };
export const burn = (k = 0.9): Anim => (t, a) => { a[8] = Math.min(k, Math.max(0, (t + 1.5) * 0.5)); };
const tip = (a: number[], ax: V3, ang: number) => { const s = Math.sin(ang / 2), [x, y, z, w] = [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)], [X, Y, Z, W] = a.slice(3, 7); a[3] = w * X + x * W + y * Z - z * Y; a[4] = w * Y - x * Z + y * W + z * X; a[5] = w * Z + x * Y - y * X + z * W; a[6] = w * W - x * X - y * Y - z * Z; };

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
function engines(o: Partial<Scenario>) {
  const g = new Show(o), R = 180; g.engine('catapult', 'raid', -7.4, 2.5, 0, cyc(5)); g.engine('trebuchet', 'raid', -3.2, 2, 0, cyc(6, 0.2)); g.engine('ballista', 'raid', 0.6, 3, 0, cyc(4, 0.4)); g.engine('ram', 'raid', 3.6, 2.2, 0, cyc(2.4, 0.2)); g.engine('tower', 'raid', 7.2, 2, 0, (t, a) => { a[8] = Math.min(1, Math.max(0, (t - 1) / 1.5)); });
  g.engine('ballista', 'home', -6.5, 7.6, 0, cyc(4)); g.engine('mangonel', 'home', -3.8, 7.6, 0, cyc(5, 0.5)); g.engine('rocks', 'home', -1.5, 7.6, 0); g.engine('rocks', 'home', 0, 7.6, 0, (_, a) => { a[8] = 0.7; }); g.engine('catapult', 'raid', 3, 7.6, R, (t, a) => { cyc(5)(t, a); a[8] = 2 + a[8] * 0.99; }); for (const [i, x] of [-8.6, -6.2, -5, -1.2].entries()) g.man('crew', 'raid', x, 3.4, i % 2 ? -90 : 90, act(11, 1.2, i * 0.3));
  // what is left when parts have broken off
  const bits = (n: number): Anim => (_, a) => { a[9] = 1 + (n * LOST) / QS; }; ([['tower', 1], ['tower', 6], ['ram', 1], ['ram', 6], ['catapult', 1]] as const).forEach(([t, n], i) => g.engine(t, 'raid', -8 + i * 3.6, -3.5, 0, bits(n))); return g;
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
/** One zombie bear. only=approach, attack, climb, hunt (over the wall, along the top and down after somebody) or death (one in the run, one on a wall). */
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
        put(from, 'windup'); for (let i = 0; i < 62; i++) step(i < 34 || !last ? ANIM.strike + i / 62 : 0); const at = from + 34; put(at, 'hit'); g.wounds.push({ tick: at, id: foe, part: last ? 'body' : 'armL', how: 'cut', by: id, yaw: yaw + Math.PI, pitch: 0, last: last || undefined }); if (last) g.events.push({ tick: at, type: 'down', id: foe, other: id, contacts: [], observed: 'down', pos: [x + Math.sin(yaw), .9, z + Math.cos(yaw)], power: 1500 }); return b;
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
    let end = 0; const b = bear(0, 6, Math.PI), at: number[] = [], drop = fall(() => end, 0, -1);
    // every blow throws the guard back a step and bends them over, and they come back for more
    const foe = g.man('guard', 'home', 0, 0, 0, (t, a) => { for (const q of at) { const s = t - q, u = s > 0 && s < .75 ? Math.sin(Math.PI * Math.sqrt(s / .75)) : 0; if (u && t < end) { tip(a, [1, 0, 0], -.3 * u); a[2] -= .3 * u; } } drop(t, a); }); b.run(0, 2.2).run(0, 1.7, 1.5); for (let i = 0; i < 4; i++) { b.blow(foe, i === 3); at.push(b.now() - 28 / HZ); } end = b.now() - 28 / HZ; b.wait(300);
  } else if (only === 'climb') {
    wall(-2.7, 7); const b = bear(0, 6, Math.PI); b.run(0, 1.1).climb(over(0, 1.1)).run(0, -7).wait(200);
  } else if (only === 'hunt') {
    let end = 0; wall(-4.5, 10); const b = bear(-3, 5, Math.PI), foe = g.man('mason', 'home', 3.4, -4.4, 0, fall(() => end, -4.4, -1)); b.run(-3, 1.1).climb(over(-3, 1.1, false)); b.run(1.6, .1, 1.46);
    b.climb({ via: [[1.6, top, .1], [1.6, top, -face - HANG], [1.6, 0, -face - HANG], [1.6, 0, -1.2]], legs: ['off', 'down', 'away'], yaw: Math.PI }).run(2.8, -3.1).blow(foe, true); end = b.now() - 28 / HZ; b.wait(300);
  } else if (only === 'death') {
    bear(-3, 9, Math.PI).run(-3, .6).die(); wall(1, 5); bear(2.8, 8, Math.PI).run(2.8, 1.1).climb(over(2.8, 1.1), HEAVE * 3.6).die(true);
  } else bear(-4, 11, Math.PI).run(-4, 5).run(1.5, 1).wait(300);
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
/** A golem losing limbs to one thing at a time. only=armshot (a ballista), armless, mangonel, trap (a swinging log), crawl or death. */
function limbs(o: Partial<Scenario>, only: string) {
  const g = new Show(o), r = .62, h = 1.73, feet = r + h;
  // what it does and when it starts. It walks or hauls itself on in between.
  const plan: [number, Act | 'down'][] = ({ armshot: [[1, 'stagger'], [3, 'torn'], [6.4, 'strike'], [10, 'torn']], armless: [[1, 'stamp'], [5, 'barge']], mangonel: [[2, 'torn'], [6, 'strike'], [8.5, 'strike']], trap: [[2, 'crash'], [9, 'grab']], crawl: [[-1.4, 'crash'], [8, 'grab'], [11.2, 'stagger']], death: [[.5, 'torn'], [3.4, 'crash'], [9.5, 'down']] } as Record<string, [number, Act | 'down'][]>)[only] ?? [];
  const lose = ({ armshot: [[3, 'armL'], [10, 'armR']], armless: [[-9, 'armL'], [-9, 'armR']], mangonel: [[2, 'armR']], trap: [[2, 'legL']], crawl: [[-1.4, 'legR']], death: [[.5, 'armR'], [3.4, 'legL']] } as Record<string, [number, Limb][]>)[only] ?? [];
  const hop = (t: number, h: number, T: number) => t > 0 && t < T ? 4 * h * t / T * (1 - t / T) : 0;
  const legAt = lose.find(l => l[1].startsWith('leg'))?.[0] ?? Infinity, path = new Map<number, [number, number]>(); let z = 1, haul = 0, was = false;
  for (let k = 0; k <= (LENGTH * HZ) / SAMPLE; k++) { // one step of the recording at a time, the way the simulator would leave it
    const t = (k * SAMPLE - 90) / HZ, a = plan.findLast(p => t >= p[0] && (p[1] === 'down' || t < p[0] + ACT[p[1]] / HZ)); let code = 0;
    if (a) { code = a[1] === 'down' ? 0 : GOLEM_POSE[a[1]] + (t - a[0]) * HZ / ACT[a[1]] * .99; was = false; }
    else if (t < legAt) z += 1.15 * SAMPLE / HZ;
    else { if (!was) haul = 0; was = true; const c = haul / HAUL, p = c % 1; code = CRAWL + c / 2 % 1 * .999; if (p > PLANT) z += .5 * SAMPLE / HZ * 2 / (1 - PLANT) * Math.sin((p - PLANT) / (1 - PLANT) * Math.PI) ** 2; haul += SAMPLE; }
    path.set(k, [z, code]);
  }
  const at = (t: number) => path.get(Math.max(0, Math.min(path.size - 1, Math.round(tickOf(t) / SAMPLE))))!, end = plan.find(p => p[1] === 'down')?.[0];
  const id = g.body('unit', 'golem', 'raid', [r, h, r], [0, feet, 0], 0, (t, a) => { const [z, code] = at(t); a[2] = z; a[8] = code; a[9] = t < 1 ? 1 : .55; if (end !== undefined && t >= end) a[9] = 0; });
  const bow = only === 'armshot' ? g.engine('ballista', 'home', 1.4, 12, 180, cyc(4, .4)) : '';
  for (const [t, part] of lose) {
    const arm = part.startsWith('arm'), s = part.endsWith('L') ? 1 : -1, [out, up, fore, tilt] = HANGS[arm ? 'arm' : 'leg'], R = arm ? .4 : .42, from: V3 = [s * out, up, at(t)[0] + fore], vel: V3 = arm ? [s * 2.4, 2.6, -3.4] : only === 'trap' ? [1.5, 2.4, -5.6] : [s * 2.2, 3.2, -4.4]; // a log from ahead knocks it out behind
    g.wound(t, id, part, only === 'armshot' ? 'bolt' : 'blow', { off: true, yaw: Math.PI, by: bow });
    g.extra.push({ b: { slot: 0, id: `limb-${part}-${id}`, parent: id, kind: 'boulder', dims: [R, 0, 0], born: tickOf(t), died: Infinity, frame: false, cut: [false, false], side: 'raid' }, a: [...from, 0, 0, Math.sin(s * tilt / 2), Math.cos(s * tilt / 2), 0, 0, 1], f: (now, a) => {
      const T = Math.max(0, now - t), T1 = (vel[1] + Math.sqrt(vel[1] ** 2 + 19.6 * (up - R))) / 9.8, u = Math.min(T, T1), slide = 1 - Math.exp(-Math.max(0, T - T1) * 3), far = u + slide * .22;
      a[0] = from[0] + vel[0] * far; a[1] = Math.max(R, from[1] + vel[1] * u - 4.9 * u * u) + hop(T - T1, .17, .37) + hop(T - T1 - .37, .04, .18); /* half a tonne of stone hardly bounces, but it does */ a[2] = from[2] + vel[2] * far; tip(a, [-1, 0, 0], (arm ? 1 : -1) * Math.PI / 2 * Math.min(1, u / T1) ** .9);
    } });
    g.at(t, 'part', id, arm ? [s * 1.4, 3.4, from[2]] : [from[0], from[1], from[2]], 1500, 'x'); if (!arm) g.at(t + ACT.crash * .4 / HZ, 'slam', id, [0, 0, at(t)[0] + 1.4], .7);
  }
  if (only === 'armshot') {
    for (const [t, part] of [[1, 'armL'], [3, 'armL'], [10, 'armR']] as const) { const x = part === 'armL' ? 1.45 : -1.45, z1 = at(t)[0] + .7, T = (12 - z1) / 30; // the point of the bolt in the shoulder joint
      if (t === 1) g.wound(t, id, part, 'bolt'); g.body('bolt', undefined, 'home', [.05, 1.3, .05], [0, 0, 0], 0, (now, a) => { const u = Math.min(1, (now - t + T) / T); a[0] = 1.4 + (x - 1.4) * u; a[1] = 1.2 + 2.2 * u; a[2] = 12 + (z1 - 12) * u; a[3] = -Math.SQRT1_2; a[4] = a[5] = 0; a[6] = Math.SQRT1_2; }, { born: tickOf(t - T), died: tickOf(t), parent: bow }); }
  }
  if (only === 'mangonel' || only === 'death') for (const [t, part] of lose) { const arm = part.startsWith('arm'), x = (arm ? 1.75 : 1.05) * (part.endsWith('L') ? 1 : -1), y = arm ? 2.8 : 1.2, z1 = at(t)[0] + (arm ? .15 : .5), T = 1.6, z0 = 14; g.body('boulder', undefined, 'home', [.2, 0, 0], [0, 0, 0], 0, (now, a) => { const u = Math.min(T, now - t + T), late = Math.max(0, now - t); a[0] = x * .4 + (x * .6) * (u / T); a[1] = Math.max(.2, 1.4 + (y - 1.4 + 4.9 * T * T) * (u / T) - 4.9 * u * u - 4.9 * late * late); a[2] = z0 + (z1 - z0) * (u / T) + Math.min(late, .7) * 2.2; }, { born: tickOf(t - T) }); }
  if (only === 'mangonel' || only === 'death') g.engine('mangonel', 'home', 0, 14, 180, cyc(5, .3));
  if (only === 'trap') { // a hanging log, let go from ahead and to its left. Two ropes from two arms keep it level, it hits the knee just past its lowest point, bounces off and swings until it hangs still
    const u = [.77, .64], v = [.64, -.77], top = 5.4, L = 4.5, hit = .35, C = [1.16, at(2)[0] - .14], P = C.map((c, i) => c + (2.4 + L * Math.sin(hit)) * u[i]), w = Math.sqrt(9.81 / L);
    const swung = (t: number) => { const s = t - 2; return s > 0 ? Math.exp(-.75 * s) * (.95 * Math.sin(w * s) - hit * Math.cos(w * s)) : Math.cos(Math.max(0, w * s + Math.acos(-hit))); }, lay = (a: number[], q: number[], ang: number) => tip(a, [q[1], 0, -q[0]], ang);
    const slack = (t: number, k: number) => k < 0 ? hop(t - 2, .42, .5) + hop(t - 2.5, .12, .28) : hop(t - 2.08, .15, .34) + hop(t - 2.42, .05, .2); // the blow kicks up the end that struck, the other follows late and little, and each rope goes slack until its end drops back into it
    g.body('log', 'post', 'home', [.24, 4.8, .24], [0, 0, 0], 0, (t, a) => { const an = swung(t); a[0] = P[0] + L * Math.sin(an) * u[0]; a[1] = top - L * Math.cos(an) + (slack(t, -1) + slack(t, 1)) / 2; a[2] = P[1] + L * Math.sin(an) * u[1]; lay(a, u, Math.PI / 2 + Math.atan2(slack(t, -1) - slack(t, 1), 3.2)); });
    for (const k of [-1.6, 1.6]) {
      const x = P[0] + k * u[0], z = P[1] + k * u[1];
      g.body('log', 'post', 'home', [.17, 5.7, .17], [x + 1.5 * v[0], 2.85, z + 1.5 * v[1]], 0); g.body('log', 'post', 'home', [.13, 1.8, .13], [x + .8 * v[0], top + .1, z + .8 * v[1]], 0, (_, a) => lay(a, v, Math.PI / 2));
      for (const end of [0, 1]) g.body('log', 'post', 'home', [.035, L / 2 + .02, .035], [0, 0, 0], 0, (t, a) => { // each rope in two halves, with a knee between them while it is slack
        const an = swung(t), y = L * Math.cos(an) - slack(t, k), far = L * Math.sin(an), d = Math.hypot(y, far), knee = Math.sqrt(Math.max(0, L * L - d * d)) / 2, mx = far / 2 + knee * y / d, my = y / 2 - knee * far / d, x0 = end ? mx : 0, y0 = end ? my : 0, x1 = end ? far : mx, y1 = end ? y : my, m = (x0 + x1) / 2;
        a[0] = x + m * u[0]; a[1] = top - (y0 + y1) / 2; a[2] = z + m * u[1]; lay(a, u, -Math.atan2(x1 - x0, y1 - y0));
      });
    }
  }
  if (only === 'trap' || only === 'crawl') { // caught between both fists he is dragged in and shaken, then let go, and reels back
    const t0 = plan.find(p => p[1] === 'grab')![0], hit = t0 + ACT.grab * CONTACT.grab / HZ, e = (x: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
    const foe = g.man('guard', 'home', 0, at(t0)[0] + 2.5, 180, (t, a) => {
      const s = t - hit, tug = .6 * e(s, .05, .34) + .4 * e(s, .47, .7), held = e(s, 0, .12) * (1 - e(s, .78, .86)), flung = Math.max(0, s - .8), air = Math.min(1, flung / .55); if (only === 'trap') a[0] -= 2.3 * Math.min(1, Math.max(0, (5.6 - t) / 1.9)); // clear of the log until it has swung
      if (s > -2.3 && s < .1) a[8] = ANIM.shield + .5; if (only === 'crawl') a[2] -= .55 * (1 - e(s, -2.25, -1.75)); // the fist comes down at his toes: he gives ground and gets his shield up
      a[2] += .12 * e(s, -.5, -.05) - .5 * tug + 2.3 * (1 - (1 - air) ** 1.6); a[1] += (.45 * 4 * air * (1 - air)) - .55 * air;
      tip(a, [1, 0, 0], .2 * e(s, -.5, -.1) * (1 - e(s, 0, .15)) - held * (.16 + .34 * tug) + 1.5 * air ** .8); if (held) tip(a, [0, 0, 1], .13 * held * Math.sin(s * 19)); // dragged in by the shoulders with his heels ploughing, then thrown on his back
      if (flung > .15) { a[8] = ANIM.down; a[9] = .3; }
    });

    const slot = (who: string) => g.make().bodies.findIndex(b => b.id === who); g.blows.push({ tick: tickOf(hit), from: slot(id), to: slot(foe), bash: true, result: 'hit', pos: [0, 1, at(t0)[0] + 2.4] });
  }
  if (end !== undefined) { g.at(end, 'down', id, [0, 1, at(end)[0]]); g.at(end + .7, 'slam', id, [0, 0, at(end)[0] + 1], .45); }
  for (const p of plan) if (p[1] === 'strike') g.at(p[0] + ACT.strike * .57 / HZ, 'slam', id, [0, 1.2, at(p[0])[0] + 2], .4);
  return g;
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
/** One way to die per spot, two rows of five from x = -6, a second and a half in. Needs &gore. &only=0..9 stages one alone. */
function gore(o: Partial<Scenario>, only: string | null) {
  const g = new Show(o), at = 1.5; for (let i = 0; i < 5; i++) g.put('block', 6, -1.6); const first = g.make().bodies.length; // a wall to be shot off
  const doom = (i: number, victim: BodyMeta['type'], by: 'rock' | 'log' | 'fall' | 'knight' | 'troll' | 'warg' | 'ballista', part: Wound['part'], how: Harm, want: (f: Fate, slot: number) => unknown) => {
    if (only && +only !== i) return;
    const x = -6 + (i % 5) * 3, z = i < 5 ? 0 : 6, when = { t: at }, high = by === 'fall' ? 3.5 : 0, slot = first + g.extra.length;
    const front = by === 'warg' ? 1.3 : by === 'troll' ? 1.75 : 1.08, T = by === 'warg' ? 49 / HZ : by === 'troll' ? 103 / HZ : 72 / HZ;
    const id = g.man(victim, 'raid', x, z, 0, (t, a) => {
      const s = Math.max(0, t - when.t), u = Math.min(1, by === 'log' ? s * s * 3 + s * 0.8 : by === 'rock' && part === 'body' ? s * s * 5 + s : by === 'warg' ? 0.05 * s + 0.62 * s ** 3 : s * s * 3.4 + s * 0.9); const over = high ? topple(s) : undefined, lean = over ? -over[0] : (by === 'log' ? 1.5 : -1.5) * u; tip(a, i === 1 ? [-0.5, 0, -0.87] : i === 2 ? [-0.6, 0, 0.8] : i === 4 ? [-0.9, 0, -0.44] : [1, 0, 0], lean); const lower = 0.6 * (1 - Math.cos(lean)); a[1] -= lower; if (by === 'log') a[2] -= 0.95 * (1 - Math.exp(-2.6 * s)); if (over) { a[1] = over[1]; a[2] += over[2]; }
      if (by === 'troll') { const f = Math.min(s, 0.97), slide = 0.5 * (1 - Math.exp(-4 * Math.max(0, s - 0.97))); a[2] -= 4.2 * f + slide; a[1] += Math.max(0, 4.5 * f - 4.9 * f * f) + 0.25 * Math.sin(Math.PI * Math.min(1, s)); } // clubs send people flying in a real siege
      if (s > 0) { a[8] = 9; a[9] = 0; }
    }, high);
    let killer = '', kind: BodyMeta['kind'] = 'unit', why = '';
    // off the head it glances aside; off a body it settles, then rolls away
    if (by === 'rock') { kind = 'boulder'; why = 'Struck by a rock'; const head = part === 'head'; killer = g.body(kind, undefined, 'home', [0.36, 0.36, 0.36], [x, 12, z], 0, (t, a) => { const s = t - when.t, m = Math.max(0, s), roll = head ? 1.9 * (1 - Math.exp(-3.4 * m)) : 2.15 * (1 - Math.exp(-1.8 * Math.max(0, m - 0.45)));
      a[1] = s < 0 ? 2.11 - 9 * s : head ? Math.max(0.36, 2.11 - 1.6 * m - 4.9 * m * m) : Math.max(0.36, Math.max(roll < 0.8 ? 0.36 + 0.12 * Math.sqrt(1 - (roll / 0.8) ** 2) : 0, 2.11 - 4.5 * m - 2 * m * m)); /* off a head away from the shield arm if there is one, off a chest over the arm it broke, clear of the face */ const way = i === 1 || !head ? -1 : 1; a[0] += way * roll; if (!head) a[2] -= 0.15 * Math.min(1, m * 4); tip(a, [0, 0, way], -roll / 0.36); }); }
    else if (by === 'log') { kind = 'log'; why = 'Crushed by a rolling log'; killer = g.body(kind, 'post', 'home', [0.2, 1.1, 0.2], [x, 0.2, z + 0.42], 0, (t, a) => { const s = t - when.t, d = s < 0 ? s * 5 : 2.3 * (1 - Math.exp(-2.5 * s)) - .14 * (1 - Math.exp(-30 * s)) * Math.exp(-7 * s); /* checked for a moment by the shins it takes away */ a[2] -= d; a[1] += 0.07 * Math.min(1, Math.max(0, (d - 0.6) * 2)) * Math.min(1, Math.max(0, (2.1 - d) * 3)); tip(a, [0, 0, 1], Math.PI / 2); tip(a, [1, 0, 0], -d / 0.2); }); }
    else if (by === 'ballista') { kind = 'engine'; why = 'Hit by a bolt'; killer = g.engine('ballista', 'home', x, z + 6, 180, (t, a) => { a[8] = t < when.t - 0.12 ? 1 : 0; }); g.body('bolt', undefined, 'home', [0.05, 1.3, 0.05], [x, 1.05, z], 0, (t, a) => { const s = t - when.t; a[2] -= Math.min(6.85, Math.max(-5, s * 30 - 1.45)); /* its point is at the chest as it kills, not its middle */ a[1] -= 0.75 * Math.min(1, Math.max(0, s * 3.4)); tip(a, [1, 0, 0], -Math.PI / 2 - 0.12 * Math.min(1, Math.max(0, s * 3.4))); }); }
    else if (by !== 'fall') { why = 'Struck'; const r = by === 'troll' ? 0.34 : 0.25, h = by === 'troll' ? 1.4 : by === 'warg' ? 0.32 : 0.6; killer = g.body('unit', by, 'home', [r, h, r], [x, r + h, z + front], 180, (t, a) => { const s = t - when.t, p = 0.55 + s / T; a[2] += (by === 'warg' ? 4.5 : 1.3) * Math.max(0, -s - 0.55 * T - 0.12) + (by === 'warg' && s > 0.95 ? 0.9 * (1 - Math.exp(-2.2 * (s - 0.95))) : 0); if (p > 0 && p < 1) a[8] = (by === 'troll' ? ANIM.sweep : ANIM.strike) + p * 0.999; }); }
    // the outcome hangs on the tick, so shift the moment until it is the one wanted
    const yaw = by === 'rock' && part === 'head' ? (i === 1 ? -1 : 1) * Math.PI / 2 : Math.PI; // a rock takes them the way it rolls
    const w = (t: number) => ({ tick: tickOf(t), part, how, yaw }), k = { kind, type: by as BodyMeta['type'] };
    for (let n = 0; n < 200; n++) { when.t = at + n / HZ; if (want(fateOf(w(when.t), k, why, victim, tickOf(when.t) * 31 + slot), slot)) break; }
    if (by !== 'fall') g.wound(when.t, id, part, how, { by: killer, yaw, pitch: -0.4, last: true });
    if (by === 'fall') { const from: V3 = [x + 9, high + 0.4, z - 9], T = Math.hypot(9, 7.55) / 24 + 0.15; /* shot from behind, off the front of the wall */ g.arrow(when.t - T, from, [x, high + 1.05, z - 1.45], 'home', false, id); g.wound(when.t, id, 'body', 'arrow', { yaw: -0.87, pitch: -0.1, last: true }); }
    else if (by === 'ballista') { g.at(when.t - 0.12, 'fired', killer, [x, 1, z + 6]); g.at(when.t + 0.24, 'fracture', 'bolt', [x, 0.55, -1.05]); } // it sticks in the wall behind
    else if (kind === 'unit') { const k = first + g.extra.findIndex(e => e.b.id === killer), pos: V3 = [x, 0.9, z + 0.4]; g.blows.push({ tick: tickOf(when.t - 0.55 * T), from: k, to: slot, bash: false, result: 'windup', pos }); g.blows.push({ tick: tickOf(when.t), from: k, to: slot, bash: false, result: 'hit', pos }); }
    g.at(when.t, 'down', id, [x, 0.9, z], 0, killer || undefined); g.events.at(-1)!.inferred = why;
  };
  doom(0, 'footman', 'rock', 'body', 'blow', f => f.flat && f.neck === undefined && Object.keys(f.broken).length > 1);
  doom(1, 'footman', 'rock', 'head', 'blow', f => f.burst);
  doom(2, 'axeman', 'rock', 'head', 'blow', f => f.neck && !f.burst && Object.keys(f.broken).length < 2);
  doom(3, 'bowman', 'log', 'legR', 'blow', f => !f.burst && !f.off && f.flat < 0.66 && f.broken.legL && f.broken.legR);
  doom(4, 'footman', 'fall', 'body', 'spike', (f, slot) => hash(f.tick, slot) < 0.55 && !(f.tick % SAMPLE)); // the neck goes as well, see fateAt, and he lands on a recorded tick, or it is heard late
  doom(5, 'footman', 'knight', 'body', 'cut', f => f.half);
  doom(6, 'axeman', 'knight', 'head', 'cut', f => f.off);
  doom(7, 'axeman', 'troll', 'armR', 'blow', f => f.off && f.neck && Object.keys(f.broken).length > 1);
  doom(8, 'bowman', 'warg', 'legL', 'cut', f => f.off);
  doom(9, 'footman', 'ballista', 'body', 'bolt', f => f.half);
  return g;
}
function traps(o: Partial<Scenario>) {
  const g = new Show(o); (['caltrops', 'pit', 'snare', 'oil', 'logroll'] as Kind[]).filter(k => k in SPEC).forEach((k, i) => { g.put(k, -7 + i * 3.4, 3); g.put(k, -7 + i * 3.4, 7, 0, {}, (t, a) => { a[8] = k === 'oil' ? (t < 6 ? 2.95 : 1) : 1; }); }); return g;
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
function Cam({ cam }: { cam: number[] }) { const { camera } = useThree(); useEffect(() => { camera.position.set(cam[0], cam[1], cam[2]); }, [camera, cam]); return <OrbitControls makeDefault target={[cam[3], cam[4], cam[5]]} maxPolarAngle={1.56} />; }
/** Frame times over the last 240 frames, on window.lbFps. */
function Meter() { const t = useMemo(() => new Float32Array(240), []), n = useMemo(() => ({ i: 0, last: 0 }), []); useFrame(({ gl }) => { const now = performance.now(); if (n.last) t[n.i++ % 240] = now - n.last; n.last = now; if (n.i > 240 && n.i % 60 === 0) { const s = [...t].sort((a, b) => a - b); Object.assign(window, { lbFps: { avg: 1000 / (s.reduce((a, b) => a + b, 0) / 240), p95: s[228], pieces: useGame.getState().bp.pieces.length, people: useGame.getState().rec?.bodies.filter(b => b.kind === 'unit').length, calls: gl.info.render.calls, tris: gl.info.render.triangles } }); } }); return null; }
const VIEWS: Record<string, number[]> = { torn: [7, 2.6, 4, 0, 1, 2], zombear: [6.5, 2.6, 6, 0, 1.2, 0], golem: [0, 6, 19, 1, 1.8, 0], dornak: [1, 3, 12, 0, 1.4, 2], beasts: [.15, 1.92, 9.3, 0, 1.54, 2.56], wild: [0, 1.5, 7, 0, .5, 2], pieces: [0, 9, 17, 0, 0.5, 4.4], engines: [0, 8, 17, 0, 1, 4], people: [0, 8, 15.5, 0, 0.4, 5], traps: [0, 8, 14, 0, 0, 5], wounds: [0, 8, 15, 0, 0.4, 4.5], gore: [0, 7, 17, 0, 0.4, 3], village: [0, 9, 16, 0, 0.6, 3], folk: [0, 8, 15, 0, 0.4, 4.5] };
export default function Gallery() {
  const q = useMemo(() => new URLSearchParams(location.search), []), kind = q.get('scene') ?? 'castle', rec = useMemo(() => { const weather: Weather = { sky: (q.get('sky') ?? 'day') as Weather['sky'], rain: +(q.get('rain') ?? 0), wind: [+(q.get('wind') ?? 3), 1] }, o = { weather }; return (kind === 'pieces' ? pieces(o) : kind === 'engines' ? engines(o) : kind === 'golem' ? (q.has('only') ? limbs(o, q.get('only')!) : golems(o)) : kind === 'dornak' ? dornakScene(new Show(o), q.get('only') ?? 'approach') : kind === 'torn' ? limbScene(new Show(o), q.get('only') ?? 'trollarm') : kind === 'zombear' ? zombears(o, q.get('only') ?? 'approach') : kind === 'beasts' ? beasts(o, q.get('only')) : kind === 'people' ? people(o) : kind === 'wounds' ? wounds(o) : kind === 'gore' ? gore(o, q.get('only')) : kind === 'traps' ? traps(o) : kind === 'village' ? village(o, q.get('state')) : kind === 'folk' ? folk(o) : castle(o, kind === 'load')).make(); }, [q, kind]);
  useEffect(() => { player.cursor = q.has('t') ? tickOf(+q.get('t')!) : 0; player.jumped++; useGame.setState({ screen: 'play', phase: 'review', rec, bp: rec.blueprint, sel: q.get('sel'), playing: !q.has('t'), quality: q.get('q') === 'low' ? 'low' : q.get('q') === 'medium' ? 'medium' : 'high', isolate: q.has('isolate'), cinema: q.has('cinema'), overlay: q.has('load'), gore: q.has('gore') }); Object.assign(window, { lb: { useGame, player } }); const loop = setInterval(() => { const g = useGame.getState(); if (!q.has('t') && !g.playing && !g.cinema) { player.cursor = 60; player.jumped++; g.set({ playing: true }); } }, 200); return () => clearInterval(loop); }, [rec, q]);
  const cam = q.has('cam') ? q.get('cam')!.split(',').map(Number) : VIEWS[kind === 'beasts' && q.has('only') ? 'wild' : kind]; return <main className="h-dvh w-full relative overflow-hidden"><Scene scenario={rec.scenario}><Meter />{cam && <Cam cam={cam} />}</Scene></main>;
}
