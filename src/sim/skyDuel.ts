// The castle's giant eagle against the horde's wyvern, or against a harpy, who takes the wyvern's part closer in and never on the ground. They fly at each other over open ground, and from there the fight is put together from clips that each lead from one hold to another: face to face in the
// air, one after the other, locked together, or on the ground (sky-beats.ts). What comes next hangs on who has the upper hand, on what was shown lately and on the ground below. The end belongs to whoever wins.
// Two eagles take a wyvern on together, in clips of their own (pair-beats.ts, all of them named Duo_). If it kills one of them, the other fights on alone.
// Everything hangs on the tick and on seeded numbers. The bodies are where the clips have the hips, so the picture (view/skyDuel.ts) needs no more than which clip runs since when.
import type { Person, Units } from './units.ts';
import { HZ, type Exchange } from './tune.ts';
import { clamp, qo, wrap, yawQ } from './math.ts';
import { land, lift, under } from './irregulars.ts';
import { able } from './units.ts';
import type { Limb } from './wounds.ts';
import { soar, WING } from './air.ts';
import { shoo, spot } from './bearDuel.ts';
import { CLIPS as ONE, TRACK, type Hold } from './sky-beats.ts';
import { PAIR_CLIPS, PAIR_TRACK } from './pair-beats.ts';

/** Rows of a clip in a tick, ticks to go into the first and out of the last, how long they fight before the one ahead makes an end of it, how fast they fly when one hunts the other and how sharply they turn then. */
export const SKY = { rate: 15 * 1.12 / HZ, enter: 40, leave: 44, longest: 24 * HZ, again: 9 * HZ, pace: 6.2, bend: 1 / 6 };
/** 0 the eagle, 1 the wyvern or the harpy, 2 the second eagle. */
export type Who = 0 | 1 | 2;
/** The row at which the clips of two eagles begin, after all those of one. */
export const PAIR = Math.max(...Object.values(ONE).map(c => c[1])) + 1;
export const CLIPS: typeof ONE = { ...ONE, ...Object.fromEntries(Object.entries(PAIR_CLIPS).map(([k, [a, b, from, to]]) => [k, [a + PAIR, b + PAIR, from, to]])) };
/** By clip: seconds into it, who strikes, how hard, and whom of the two eagles if it is the wyvern: the first if nothing is said. */
export const STRIKES: Record<string, [at: number, who: Who, harm: number, whom?: 0 | 2][]> = {
  Air_TalonStrike: [[1.05, 0, 2]], Air_ToClinch: [[1.2, 0, 1]], Air_DiveStrike: [[2.75, 0, 3]], Chase_SnapAndRoll: [[.95, 1, 1]], Chase_TailSnap: [[.8, 1, 2]], Clinch_BiteAndShake: [[.8, 1, 2]], Clinch_BeakStrikes: [[.67, 0, 1], [1.07, 0, 1]],
  Clinch_BreakAway: [[.45, 0, 1]], Clinch_Crash: [[2.65, 1, 1], [5.65, 1, 1]], Ground_LeapStrike: [[1.05, 0, 2]], Ground_OverTheEdge: [[1.05, 0, 1], [3.3, 0, 1]], Finish_EagleFalls: [[.8, 1, 1]],
  Duo_FeintAndStrike: [[1.5, 2, 2]], Duo_OneTwo: [[1.05, 0, 1], [1.8, 2, 2]], Duo_TailSwat: [[1, 1, 3, 2]], Duo_DecoyAndDive: [[2.75, 0, 2]], Duo_TailGrab: [[.95, 1, 1], [1.55, 2, 1]], Duo_BreakTheChase: [[.8, 1, 1], [1.45, 2, 2]], Duo_Rescue: [[.8, 1, 2], [2.12, 2, 1]],
  Duo_TearTogether: [[.38, 2, 1], [.67, 0, 1], [1.32, 2, 1]], Duo_ShakeAndTwist: [[1.6, 1, 1, 2], [2.15, 2, 1]], Duo_ThrownOff: [[.45, 1, 1], [.5, 1, 2, 2]], Duo_CrashAndGuard: [[2.65, 1, 1], [5.65, 1, 1]], Duo_Shield: [[1.35, 2, 2]], Duo_FinishTogether: [[1.05, 0, 1], [1.75, 2, 1]], Duo_WyvernBeatsBoth: [[.8, 1, 1]],
};
/** The clips that can end it, by who wins, and the second at which the other one is done for. */
export const ENDS: Record<string, number>[] = [{ Air_TalonStrike: 1.1, Clinch_BreakAway: .5, Ground_OverTheEdge: 3.4 }, { Finish_EagleFalls: 2.75, Chase_TailSnap: .85, Clinch_Crash: 5.7 }];
/** The same for two eagles, and when each falls that the wyvern kills. It is rid of the second one alone in a clip that the first flies on from. */
export const PAIR_ENDS: typeof ENDS = [{ Duo_OneTwo: 1.85, Duo_FeintAndStrike: 1.55, Duo_BreakTheChase: 1.5, Duo_TearTogether: 1.4, Duo_FinishTogether: 3.35 }, { Duo_WyvernBeatsBoth: 2.75 }];
const SECOND: Record<string, number> = { Duo_WyvernBeatsBoth: 1.45, Duo_TailSwat: 1.02 }, SWAT = 'Duo_TailSwat';
/** What the winner tears off in the clip that ends it: the second, which part (arms are wings), whether beak or jaws have it or the claws of that side, and the second at which it is let fall. Each where the two really have hold of each other. */
export interface Rip { at: number; part: Limb; by: 'mouth' | 'L' | 'R'; go: number; /** it is the second eagle that does it */ second?: true }
export const RIPS: Record<string, Rip[]> = {
  Air_TalonStrike: [{ at: 1.05, part: 'armL', by: 'R', go: 1.95 }], Clinch_BreakAway: [{ at: .45, part: 'armL', by: 'mouth', go: 1.5 }], Ground_OverTheEdge: [{ at: 3.3, part: 'armR', by: 'L', go: 4.3 }],
  Finish_EagleFalls: [{ at: .8, part: 'armR', by: 'mouth', go: 1.9 }, { at: 2.2, part: 'legR', by: 'L', go: 3.2 }], Chase_TailSnap: [{ at: .8, part: 'legL', by: 'mouth', go: 1.8 }], Clinch_Crash: [{ at: .2, part: 'armR', by: 'mouth', go: 1.5 }, { at: 1.3, part: 'legR', by: 'L', go: 2.4 }],
  Duo_OneTwo: [{ at: 1.85, part: 'armR', by: 'R', go: 2.9, second: true }], Duo_FeintAndStrike: [{ at: 1.55, part: 'armR', by: 'R', go: 2.6, second: true }], Duo_BreakTheChase: [{ at: 1.5, part: 'armR', by: 'R', go: 2.5, second: true }], Duo_TearTogether: [{ at: 1.32, part: 'armR', by: 'R', go: 2.3, second: true }, { at: 1.1, part: 'armL', by: 'R', go: 2 }],
  Duo_FinishTogether: [{ at: 2.6, part: 'armR', by: 'R', go: 3.9, second: true }, { at: 3.3, part: 'armL', by: 'R', go: 4.1 }], Duo_WyvernBeatsBoth: [{ at: .8, part: 'armR', by: 'mouth', go: 1.9 }, { at: 2.2, part: 'legR', by: 'L', go: 3.2 }],
};
/** When something heavy meets the ground, or one of them cries out: 'slam' is seen and heard, cries are for the picture. */
const SLAMS: Record<string, [number, number][]> = { Duo_CrashAndGuard: [[2.65, .8], [5.65, .9]], Duo_ToGround: [[2.1, .5]], Clinch_Crash: [[2.65, .8], [5.65, .9]], Air_ToGround: [[2.1, .5]] };
const FALLS = 'Finish_EagleFalls', ONLY_END = new Set([FALLS, 'Duo_FinishTogether', 'Duo_WyvernBeatsBoth']), IDLE: Record<Hold, string> = { AIR: 'Air_Idle', CHASE: 'Chase_Idle', CLINCH: 'Clinch_Idle', DOUBLE: '', GROUND: 'Ground_Idle' };
/** Hanging in a hold until something comes up. */
const idle = (h: Hold, pair: boolean) => pair ? `Duo_${h[0]}${h.slice(1).toLowerCase()}_Idle` : IDLE[h];
const NAMES = Object.keys(CLIPS), EDGE = Object.fromEntries(NAMES.map(k => [k, (STRIKES[k] ?? []).reduce((s, [, who, harm]) => s + (who ? -harm : harm), 0)]));
export const clipAt = (row: number) => NAMES.find(k => row >= CLIPS[k][0] && row < CLIPS[k][1] + 1)!;
const AFTER = (h: Hold, pair: boolean) => NAMES.filter(k => CLIPS[k][2] === h && k.startsWith('Duo_') === pair && !k.endsWith('_Idle'));
/** How many clips it takes from one hold to another. */
const steps = (a: Hold, b: Hold, pair = false): number => { let at = [a], n = 0; for (; n < 4 && !at.includes(b); n++) at = at.flatMap(h => AFTER(h, pair).filter(k => !ONLY_END.has(k)).map(k => CLIPS[k][3])); return n; };

/** What comes after a clip that ends in this hold. end: the clip the fight is to end with, once it is settled. favour: who should get the better of it. played: the latest clips. fits: whether there is room. roll: from 0 to 1. */
export function choose(hold: Hold, { end, favour, played, fits, roll, pair = false }: { end?: string; favour: 0 | 1; played: readonly string[]; fits: (k: string) => boolean; roll: number; /** two eagles */ pair?: boolean }): string {
  let all = AFTER(hold, pair).filter(k => !ONLY_END.has(k) && fits(k));
  if (end) { const h = CLIPS[end][2]; if (h === hold) return end; const near = Math.min(...all.map(k => steps(CLIPS[k][3], h, pair))); all = all.filter(k => steps(CLIPS[k][3], h, pair) === near); }
  else for (let n = Math.min(played.length, 6); n > 0; n--) { const fresh = all.filter(k => !played.slice(-n).includes(k)); if (fresh.length) { all = fresh; break; } if (n === 1) all = []; } // the longer ago the better
  if (!all.length) return idle(hold, pair);
  const weight = all.map(k => { const edge = favour ? -EDGE[k] : EDGE[k]; return edge > 0 ? 1 : edge ? .3 : k === 'Air_RoarAndScream' || k.endsWith('_Circle') ? .4 : .7; }); let left = roll * weight.reduce((a, b) => a + b, 0);
  return all.find((_, i) => (left -= weight[i]) < 0) ?? all.at(-1)!;
}

/** A harpy is slighter than the wyvern the clips were made for: she is so much nearer to the eagle, and nearer yet where a blow has to reach. By clip: the second, and how near then. */
const SLIGHT = .82, LUNGE: Record<string, [number, number]> = { Air_TalonStrike: [1.05, .6], Air_WyvernLunge: [.95, .6], Chase_TailSnap: [.8, .6], Chase_SnapAndRoll: [.95, .65] };
function nearer(row: number) { const k = clipAt(Math.min(row, TOTAL)), l = LUNGE[k]; if (!l) return SLIGHT; const s = clamp(1 - Math.abs((row - CLIPS[k][0]) / 15 - l[0]) / .75, 0, 1); return SLIGHT + (l[1] - SLIGHT) * s * s * (3 - 2 * s); }
const TOTAL = PAIR - 1, rows = (s: string) => new Int16Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);
let track: Int16Array | undefined, both: Int16Array | undefined;
/** Where the hips of one are in a row, in metres from the middle of the ground of the clips. slight: the other one is a harpy. */
export function hips(row: number, who: Who, slight = false): [number, number, number] {
  if (slight && who) { const e = hips(row, 0), w = hips(row, 1), k = nearer(row), [a] = CLIPS[FALLS], u = clamp((row - a) / 15 - 1.6, 0, 1.5) / 1.5, s = row >= a && row <= CLIPS[FALLS][1] ? u * u * (3 - 2 * u) : 0; if (s) hips(0, 0).forEach((x, i) => { e[i] += (x - e[i]) * s; }); /* she does not go down with an eagle that falls */ return [e[0] + (w[0] - e[0]) * k, e[1] + (w[1] - e[1]) * k, e[2] + (w[2] - e[2]) * k]; }
  const pair = row >= PAIR, t = pair ? both ??= rows(PAIR_TRACK) : track ??= rows(TRACK), wide = pair ? 9 : 6, x = clamp(pair ? row - PAIR : row, 0, t.length / wide - 1.001), i = Math.floor(x), f = x - i, o = i * wide + who * 3, m = (k: number) => (t[k] + (t[k + wide] - t[k]) * f) / 100; return [m(o), m(o + 1), m(o + 2)];
}
interface Place { x: number; y: number; z: number; /** the eagle looks along x of the clips, which lies this far round */ yaw: number; /** how the way they fly is bent, 1 / radius */ bend: number }
/** From the ground of the clips to the yard: x, y, z, and which way the one there looks. */
function lay(p: Place, [x, y, z]: readonly number[], who: Who): [number, number, number, number] {
  let a = 0; if (Math.abs(p.bend) > 1e-4) { const R = 1 / p.bend; a = x * p.bend; [x, z] = [(R - z) * Math.sin(a), R - (R - z) * Math.cos(a)]; }
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw); return [p.x + x * c + z * s, p.y + y, p.z - x * s + z * c, wrap(p.yaw - a + (who ? -1 : 1) * Math.PI / 2)];
}
interface Bout { /** the eagle, the other, and the second eagle if there is one */ all: Person[]; /** those of them that this fight has killed */ gone: Set<Person>; /** two eagles are at it, in clips of their own */ pair: boolean; /** against a harpy */ slight: boolean; start: number; /** still flying at each other */ nears: boolean; clip: string; at: number; tick: number; place: Place; /** where they come back to */ site: [number, number]; side: 1 | -1; played: string[]; won?: 0 | 1; end?: string; /** whoever loses is done for */ dead?: boolean; /** the loser has lost a wing or a leg already */ torn?: boolean; roared?: boolean; off: number[][]; pace: number }
const whole = (p: Person) => able(p) && p.hp > 0 && !p.b.gone, wins = (D: Bout, who: number) => (who === 1 ? 1 : 0) === D.won;
/** Who of them is still in it. */
const still = (D: Bout) => D.all.map((_, i) => i as Who).filter(i => !D.gone.has(D.all[i]));
const free = (p: Person) => able(p) && p.hp > 0 && !p.b.gone && p.state !== 'retreat' && !p.mem.caught && !p.mem.prey;
/** The highest thing under a place. Past the sides of the yard stand banks and trees that the battle knows nothing of. */
const BANK = 5, top = (us: Units, x: number, z: number) => { const y = us.sim.s.yard; return x < y.x0 || x > y.x1 || z < y.z0 || z > y.z1 ? BANK : under(us, x, 24, z)?.y ?? 0; };
/** The place nearest to this one that is so far from every side of the yard, or in the middle of it. */
const inside = (us: Units, x: number, z: number, by: number): [number, number] => { const y = us.sim.s.yard, one = (v: number, a: number, b: number) => b - a > 2 * by ? clamp(v, a + by, b - by) : (a + b) / 2; return [one(x, y.x0, y.x1), one(z, y.z0, y.z1)]; };

/** Room for a clip: level ground under whoever is on it, and nothing as high as they are where they fly. */
function room(us: Units, p: Place, clip: string) {
  const [a, b] = CLIPS[clip]; for (let r = a; r <= b; r += 6) for (const who of (a < PAIR ? [0, 1] : [0, 1, 2]) as Who[]) { const h = hips(r, who), low = h[1] < 1.7; for (const d of low ? [-1, 0, 1] : [0]) { const q = lay(p, [h[0] + d, h[1], h[2]], who), g = top(us, q[0], q[2]) - p.y; if (low ? Math.abs(g) > .3 : g > h[1] - 1.5) return false; } } return true;
}

export class SkyDuels {
  private on = new Map<Person, Bout>();
  busy(p: Person) { return this.on.has(p); }
  meet(us: Units) {
    const S = us.sim, t = S.tick; if (t % 10) return;
    for (const e of us.list) if (e.type === 'giantEagle' && !this.on.has(e) && free(e) && !e.mem.saved && t >= Number(e.mem.parted ?? 0) && !us.list.some(o => o.side !== e.side && o.mem.prey && able(o))) {
      const w = us.list.filter(o => (o.type === 'wyvern' || o.type === 'harpy') && o.side !== e.side && !this.on.has(o) && free(o) && t >= Number(o.mem.parted ?? 0)).sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z))[0]; if (!w || Math.hypot(w.x - e.x, w.z - e.z) > 40) continue;
      // The other eagle comes too, if it is a wyvern.
      const f = w.type === 'wyvern' ? us.list.find(o => o !== e && o.type === 'giantEagle' && o.side === e.side && !this.on.has(o) && free(o) && !o.mem.saved && t >= Number(o.mem.parted ?? 0) && Math.hypot(o.x - w.x, o.z - w.z) <= 40) : undefined, all = f ? [e, w, f] : [e, w], pair = !!f;
      const mx = (e.x + w.x) / 2, mz = (e.z + w.z) / 2, yaw = Math.atan2(-(w.z - e.z), w.x - e.x), at = (x: number, z: number): Place => ({ x, z, y: top(us, x, z), yaw, bend: 0 });
      // Over open ground if there is any near, best of all where nobody stands.
      let place = at(...inside(us, mx, mz, 6)); const spots = [0, 3, 6, 9, 12].flatMap(r => Array.from({ length: r ? 8 : 1 }, (_, k) => at(...inside(us, mx + Math.sin(k * Math.PI / 4) * r, mz + Math.cos(k * Math.PI / 4) * r, 6)))), low = pair ? ['Duo_Shield', 'Duo_CrashAndGuard'] : ['Ground_LeapStrike', 'Clinch_Crash'];
      const good = spots.filter(p => low.every(k => room(us, p, k))), empty = (p: Place) => !us.list.some(o => !all.includes(o) && !o.b.gone && Math.hypot(o.x - p.x, o.z - p.z) < 4); place = good.find(empty) ?? good[0] ?? place;
      const D: Bout = { all, gone: new Set(), pair, slight: w.type === 'harpy', start: t, nears: true, clip: idle('AIR', pair), at: 0, tick: t, place, site: [place.x, place.z], side: S.rand(e.i + w.i, 97) < .5 ? 1 : -1, played: [], off: [], pace: 0 };
      for (const p of all) { this.on.set(p, D); us.quit(p); us.root(p, 0); p.path = []; p.face = null; lift(p); }
      S.emit('order', e.id, f ? `${us.name(e)}, ${us.name(f)} and ${us.name(w)} went for each other` : `${us.name(e)} and ${us.name(w)} went for each other`, us.at(e), { other: w.id });
    }
  }
  private tell(us: Units, D: Bout, e: Partial<Exchange>, from: Who = 0, to: Who = from === 1 ? 0 : 1) { us.sim.exchange({ tick: us.sim.tick, from: D.all[from].b.slot, to: D.all[to].b.slot, bash: false, result: 'grapple', start: D.start, pos: spot(us, D.all[to]), ...e }); }
  private play(us: Units, D: Bout, clip: string, over = 0) {
    if (clip.endsWith('_ToChase')) { const [a, b] = ([1, -1] as const).map(k => { const [x, z] = this.hub(D.place, k), c = inside(us, x, z, 9); return Math.hypot(c[0] - x, c[1] - z); }); if (Math.abs(a - b) > .5) D.side = a < b ? 1 : -1; } D.clip = clip; D.at = CLIPS[clip][0] + over; D.tick = us.sim.tick; D.played.push(clip);
    const beat = { at: D.at, yaw: D.place.yaw }; if (D.pair) for (const k of [0, 2] as const) this.tell(us, D, { bear: 'duel', beat: { ...beat, pair: k } }, k); else this.tell(us, D, { bear: 'duel', beat });
  }
  /** The middle of the round they fly when one hunts the other. */
  private hub(p: Place, side: number): [number, number] { const R = side / SKY.bend; return [p.x + Math.sin(p.yaw) * R, p.z + Math.cos(p.yaw) * R]; }
  private next(us: Units, D: Bout): string | undefined {
    const [e, w, f] = D.all, S = us.sim, t = S.tick, hold = CLIPS[D.clip][3], fits = (k: string) => CLIPS[k][3] !== 'GROUND' && CLIPS[k][2] !== 'GROUND' || k === 'Duo_TakeOff' || !D.slight && room(us, { ...D.place, bend: 0 }, k);
    if (D.dead) { if (D.pair && !D.won) return; D.pair = false; if (hold === 'CHASE') return 'Chase_ToAir'; if (hold !== 'AIR' || D.roared) return; D.roared = true; return 'Air_RoarAndScream'; }
    // One eagle is left, and in the hold in which the clips of one eagle begin.
    if (D.pair && D.gone.has(f)) { D.pair = false; D.end = undefined; D.played = []; D.start = Math.max(D.start, t - SKY.longest * 2 / 3); }
    const { pair } = D, birds = pair ? [e, f] : [e], left = birds.reduce((n, p) => n + p.hp / p.maxHp, 0) / birds.length, spent = birds.every(p => p.hp <= 1);
    // When it has gone on for long enough and the wyvern has the better of two eagles, it is rid of the second one first.
    const swat = pair && !spent && w.hp > 1 && (f.hp <= 1 || t - D.start > SKY.longest && left < w.hp / w.maxHp);
    if (D.won === undefined && !swat && (spent || w.hp <= 1 || t - D.start > SKY.longest)) D.won = spent && w.hp > 1 ? 1 : w.hp <= 1 && !spent ? 0 : left >= w.hp / w.maxHp ? 0 : 1;
    const far = (k: string) => steps(hold, CLIPS[k][2], pair) + (D.played.at(-1) === k ? 6 : D.played.at(-2) === k ? 2 : 0); // not what was shown just now
    /** Whether two eagles can still come to that end: one on the ground needs a way down to it. */
    const near = (k: string) => fits(k) && (CLIPS[k][2] !== 'GROUND' || hold === 'GROUND' || fits('Duo_ToGround'));
    if (D.won !== undefined && (!D.end || D.end === SWAT || (pair ? !near(D.end) : !fits(D.end) && CLIPS[D.end][2] === hold))) { const l = Object.keys((pair ? PAIR_ENDS : ENDS)[D.won]), i = Math.floor(S.rand(t, e.i + 98) * l.length); D.end = [...l.slice(i), ...l.slice(0, i)].filter(k => !CLIPS[k].includes('GROUND') || (pair ? near(k) : hold !== 'AIR' && fits(k))).sort((a, b) => far(a) - far(b))[0]; }
    else if (D.won === undefined && swat) D.end = D.played.at(-1) === SWAT ? undefined : SWAT; // not twice running
    const ahead = clamp(.5 + (left - w.hp / w.maxHp) * .6, .25, .75), favour = S.rand(t, e.i + 95) < ahead ? 0 : 1;
    return choose(hold, { end: D.end, favour, played: D.played, fits, roll: S.rand(t, e.i + 96), pair });
  }
  step(us: Units) {
    const S = us.sim, t = S.tick;
    for (const D of new Set(this.on.values())) {
      const [e, w] = D.all, live = still(D).filter(i => whole(D.all[i]));
      if (D.dead ? !live.some(i => wins(D, i)) : live.length < still(D).length) { this.part(us, D); continue; }
      if (D.nears) { this.near(us, D); continue; }
      let row = D.at + (t - D.tick) * SKY.rate; const [a, b] = CLIPS[D.clip];
      if (row >= b) { const k = this.next(us, D); if (!k) { this.part(us, D); continue; } this.play(us, D, k, row - b); row = D.at; }
      else if (t > D.tick) {
        const now = (sec: number) => { const at = a + sec * 15; return at > row - SKY.rate && at <= row; }, last = D.end === D.clip;
        if (!D.dead) { for (const [sec, who, harm, whom] of STRIKES[D.clip] ?? []) if (now(sec)) this.strike(us, D, who, harm, whom ?? 0); if (last && D.won !== undefined) for (const [i, c] of (RIPS[D.clip] ?? []).entries()) if (now(c.at) && S.rand(D.start, e.i + 101 + i) < (i ? .6 : .95)) this.rip(us, D, c);
          if (last && D.pair && SECOND[D.clip] && now(SECOND[D.clip])) this.kill(us, D, row, 2);
          if (last && D.won !== undefined && now((D.pair ? PAIR_ENDS : ENDS)[D.won][D.clip])) this.kill(us, D, row, D.won ? 0 : 1); }
        for (const [sec, power] of SLAMS[D.clip] ?? []) if (now(sec) && (!D.dead || D.won)) S.emit('slam', w.id, D.clip.endsWith('_ToGround') ? `${us.name(w)} landed` : `${us.name(w)} and ${us.name(e)} hit the ground`, spot(us, sec === 2.65 ? e : w), { power });
      }
      this.move(us, D, row); for (const who of still(D)) if (whole(D.all[who])) this.hold(us, D, who, row);
      if (hips(row, 1, D.slight)[1] < 1.7) for (const who of still(D)) if (who !== 1) shoo(us, D.all[who], w, 1.8);
    }
  }
  /** Each flies to where the first clip has it. */
  private near(us: Units, D: Bout) {
    const t = us.sim.tick, first = CLIPS[idle('AIR', D.pair)][0], far = D.all.map((p, i) => { const q = lay(D.place, hips(first, i as Who, D.slight), i as Who); us.note(p, 'fight', `Going for ${us.name(D.all[i === 1 ? 0 : 1])}`); return soar(us, p, [q[0], q[1], q[2]], false, 1.25); });
    if (Math.max(...far) > 1.1 && t - D.start < 9 * HZ) return; if (Math.max(...far) > 3) { this.part(us, D); return; }
    D.nears = false; D.start = t; D.off = D.all.map((p, i) => { const q = lay(D.place, hips(first, i as Who, D.slight), i as Who), at = us.at(p); return [at[0] - q[0], at[1] - q[1], at[2] - q[2], wrap(p.yaw - q[3])]; }); D.clip = idle('AIR', D.pair); this.play(us, D, this.next(us, D) ?? D.clip);
  }
  /** Where the ground of the clips lies: over whatever stands below, or on the ground if they are; back to the open when they have strayed; and along when one hunts the other. */
  private move(us: Units, D: Bout, row: number) {
    const [a, b, from, to] = CLIPS[D.clip], u = (row - a) / (b - a), p = D.place, t = us.sim.tick, ease = u * u * (3 - 2 * u), chase = (from === 'CHASE' ? 1 - (to === 'CHASE' ? 0 : ease) : 0) + (from !== 'CHASE' && to === 'CHASE' ? ease : 0), low = from === 'GROUND' || to === 'GROUND';
    p.bend = chase * SKY.bend * D.side; const v = SKY.pace * chase / HZ; if (v) { p.x -= Math.cos(p.yaw) * v; p.z += Math.sin(p.yaw) * v; p.yaw = wrap(p.yaw + v * p.bend); const h = this.hub(p, D.side), c = inside(us, h[0], h[1], 9), dx = c[0] - h[0], dz = c[1] - h[1], d = Math.hypot(dx, dz), k = Math.min(2 * chase / HZ, d * .03) / (d || 1); p.x += dx * k; p.z += dz * k; }
    else if (!low) { const dx = D.site[0] - p.x, dz = D.site[1] - p.z, d = Math.hypot(dx, dz), k = Math.min(1.6 / HZ, d * .02) / (d || 1); p.x += dx * k; p.z += dz * k; }
    if (t % 6 === 0 || !D.pace) {
      const q = { ...p, y: 0 }, at = (x: number, z: number) => { const g = lay(q, [x, 0, z], 0); return top(us, g[0], g[2]); };
      if (low) D.pace = clamp((at(0, 0) - p.y) * 1.5, -1.5, 4) || 1e-6;
      else { // as high as whatever lies under them and before them, by the time they are there
        let most = -9, up = 0; for (const x of [-4.5, -2, 0, 2, 4.5]) for (const z of [-1.8, 0, 1.8]) most = Math.max(most, at(x, z));
        const last = D.clip === D.end && D.won !== undefined ? a + (D.pair ? PAIR_ENDS : ENDS)[D.won][D.clip] * 15 : Infinity; // whoever is done for by then falls alone
        for (let n = 0; n <= 90; n += 15) for (const who of still(D)) { if (!wins(D, who) && (D.dead || row + n * SKY.rate > last)) continue; const [x, y, z] = hips(Math.min(row + n * SKY.rate, b), who, D.slight); for (const d of [-1, 0, 1]) { const h = at(x + d - SKY.pace * chase * n / HZ, z) + Math.max(0, 2.2 - y); most = Math.max(most, h); up = Math.max(up, (h - p.y) / Math.max(.25, n / HZ)); } }
        D.pace = (up > 0 ? Math.min(up * 1.1, 7) : clamp((most - p.y) * 1.5, -1.5, 4)) || 1e-6;
      }
    }
    p.y += D.pace / HZ;
  }
  /** A blow that lands. Only the last one takes a life. */
  private strike(us: Units, D: Bout, who: Who, harm: number, whom: 0 | 2) {
    const v = who === 1 ? whom : 1, from = D.all[who], to = D.all[v], least = D.pair && !v && D.all[2].hp > 1 ? 2 : 1; /* the first eagle has something left for as long as the second has: it is the second that can fall alone */ if (D.gone.has(to)) return;
    const n = Math.min(D.slight ? who ? harm + 1 : 1 : harm, to.hp - least); /* against her fewer clips strike the eagle, and she has little to lose */ if (n > 0) us.hurt(to, n, from.id, `${from.type === 'wyvern' ? 'Bitten by' : 'Torn by'} ${us.name(from)}`, 'cut', 'body'); this.tell(us, D, { bear: 'blow', result: 'hit' }, who, v);
  }
  /** Only ever off one that is about to die, and dies too if the other is killed first (part): nobody flies on with one wing. */
  private rip(us: Units, D: Bout, c: Rip) { D.torn = true; const from = D.all[D.won ? 1 : c.second ? 2 : 0], to = D.all[D.won ? 0 : 1]; us.hurt(to, .01, from.id, `Torn apart by ${us.name(from)}`, 'cut', c.part, undefined, true); }
  private kill(us: Units, D: Bout, row: number, who: Who) {
    const by: Who = who === 1 ? 0 : 1, from = D.all[by], to = D.all[who], a = lay(D.place, hips(row - 1, who, D.slight), who), b = lay(D.place, hips(row, who, D.slight), who), v = [0, 1, 2].map(i => clamp((b[i] - a[i]) * SKY.rate * HZ, -7, 7));
    this.on.delete(to); D.gone.add(to); if (who < 2) D.dead = true; to.b.rb.setGravityScale(1, true); us.hurt(to, to.hp, from.id, `${by ? 'Thrown down by' : 'Struck down by'} ${us.name(from)}`, 'cut', 'body'); to.b.rb.setLinvel({ x: v[0], y: v[1], z: v[2] }, true); this.tell(us, D, { bear: 'blow', result: 'hit' }, by, who);
  }
  private part(us: Units, D: Bout) {
    if (!D.nears) { this.tell(us, D, { bear: 'part' }, D.won ?? 0); if (D.all[2] && !D.gone.has(D.all[2])) this.tell(us, D, { bear: 'part' }, 2); } const lame = D.all[D.won ? 0 : 1]; if (D.torn && !D.dead && able(lame) && lame.hp > 0) { const by = D.all[D.won!]; lame.b.rb.setGravityScale(1, true); us.hurt(lame, lame.hp, by.id, `Torn apart by ${us.name(by)}`, 'cut', 'body'); }
    const t = us.sim.tick, ground = hips(D.at + (t - D.tick) * SKY.rate, 1)[1] < 1.2 && CLIPS[D.clip][3] === 'GROUND', again = D.pair && !D.dead ? 2 * HZ : SKY.again; // something else brought one of three down: the others are soon back at it
    for (const p of D.all) { if (this.on.get(p) !== D) continue; this.on.delete(p); p.mem.parted = t + again; p.mem.over = undefined; p.mem.mark = null; p.mem.tx = null; if (!p.b.gone && able(p) && p.type === 'wyvern' && !D.nears && ground) { land(us, p); p.mem.idle = t; p.mem.retry = t + 3 * HZ; us.root(p, SKY.leave); } }
  }
  /** Keeps a body where its clip has the hips. */
  private hold(us: Units, D: Bout, who: Who, row: number) {
    const p = D.all[who], o = D.all[who === 1 ? 0 : 1], q = lay(D.place, hips(row, who, D.slight), who), s = clamp((us.sim.tick - D.start) / SKY.enter, 0, 1), k = 1 - s * s * (3 - 2 * s), f = D.off[who], at = p.b.rb.translation(), go = (i: number, now: number) => (q[i] + f[i] * k - now) * HZ;
    if (p.mem.ride !== 'air') lift(p); p.path = []; p.goal = null; p.face = null; p.mem.job = 'own'; p.pose = WING.fly; p.poseT = .5; us.note(p, 'fight', D.dead ? `Crying out over ${us.name(o)}` : `Fighting ${us.name(o)}`);
    p.yaw = wrap(q[3] + f[3] * k); p.b.rb.setRotation(qo(yawQ(p.yaw)), true); p.b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); p.b.rb.setLinvel({ x: go(0, at.x), y: go(1, at.y), z: go(2, at.z) }, true);
  }
}
