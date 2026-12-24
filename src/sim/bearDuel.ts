// Beasts on the ground against each other: the castle's bear and the horde's, or a warg and the castle's bear or dog. The fight is not one piece. It is put together as it goes from the beats of a long one (bear-beats.ts, warg-beats.ts, dog-beats.ts): which comes next hangs on
// where the last one leaves the two, on who has the upper hand, on what was shown lately and on the room around them. Of two bears either can play either part. The end belongs to whoever really wins.
// Everything hangs on the tick and on seeded numbers, and the picture (view/duel.ts) follows from the cues alone.
import type { Person, Units } from './units.ts';
import { ANIM, HZ, type Exchange } from './tune.ts';
import { clamp } from './math.ts';
import type { V3 } from './model.ts';
import { LIMBS, lost } from './wounds.ts';
import { clawless } from './limbs.ts';
import { swims } from './zombear.ts';
import * as BEARS from './bear-beats.ts';
import * as WARGS from './warg-beats.ts';
import * as DOGS from './dog-beats.ts';

const { CUTS } = BEARS;

/** Rows of the long fight in a tick, ticks to go from one beat to the next, to rise into the first and to come out of the last, and how long a pair fights before the one ahead makes an end of it. */
export const DUEL = { rate: 15 * 1.3 / HZ, join: 24, enter: 34, leave: 40, longest: 10 * HZ, again: 8 * HZ };
/** The beats a fight can open with, those only its end can have, the last hold, and the row at which the winner has roared enough. */
export const OPEN = [0, 1, 17, 18], END = [30, 31, 32], HOLD = 31, ROARED = CUTS[33] - 22;
/** By beat: seconds into it, who strikes (0 the first, 1 the second), and how hard at least. */
export const BLOWS: [at: number, who: 0 | 1, harm: number][][] = [
  [], [[2.47, 0, 1], [3.17, 1, 1]], [[1.1, 1, 1], [2.13, 0, 1], [4.47, 1, 1]], [[.8, 1, 1], [2.57, 0, 1], [3.63, 0, 1], [4.4, 1, 1]], [[.6, 0, 1], [1.4, 1, 1], [3.77, 0, 1], [5.53, 1, 1]],
  [[.3, 0, 1], [1.4, 0, 2]], [[.87, 0, 1], [1.93, 0, 1], [2.8, 1, 1], [3.07, 0, 1]], [[.55, 1, 1]], [[2.23, 0, 1], [3.07, 1, 1]], [[.87, 1, 1], [4.2, 1, 1], [6.2, 1, 1]],
  [[2, 0, 1], [3.3, 1, 1]], [[2.07, 0, 1], [3.83, 0, 1], [4.27, 1, 1]], [[3.33, 1, 1], [4.97, 1, 1]], [[2.4, 0, 1], [3.87, 1, 1], [5.17, 0, 1]], [[.73, 0, 1], [3.8, 0, 1]],
  [[.53, 0, 1], [3.77, 0, 1]], [[.47, 1, 1], [3.7, 1, 1]], [], [], [[.53, 0, 1], [5.23, 1, 1]],
  [[.23, 0, 1], [1.3, 0, 1], [2.37, 0, 1]], [[1.17, 0, 1], [4.73, 1, 1]], [[2.6, 0, 1], [4.57, 1, 1], [5.83, 0, 1], [7.43, 1, 1]], [[1.8, 0, 2]], [[.97, 0, 1], [2.37, 1, 1], [4, 1, 1]],
  [[1.8, 1, 1], [3.27, 1, 1], [4.47, 1, 1]], [[1.8, 0, 2]], [[1.03, 0, 1], [1.8, 1, 1], [3.37, 0, 1]], [[1.67, 1, 1], [4.2, 0, 1]], [[1.03, 0, 1], [2.37, 0, 1], [4.87, 1, 1]],
  [[1.4, 0, 1]], [[1.2, 0, 1], [3.9, 0, 99]], [],
];
/** The same for a bear, always the first, and a warg. */
const BITES: typeof BLOWS = [
  [], [[1.1, 0, 1], [2.6, 1, 1]], [], [[1.05, 1, 1], [2.5, 1, 1]], [[1.1, 1, 1]], [[1.2, 1, 1], [2.9, 0, 1]], [[1.5, 0, 1]], [[2.07, 1, 1], [3.93, 1, 1]], [[1.2, 0, 2]], [[1.1, 0, 1], [3.17, 1, 1]],
  [[.85, 1, 1], [1.12, 0, 1]], [[1.5, 0, 2], [2.4, 0, 1]], [[.67, 0, 1], [1.8, 0, 1], [3.03, 0, 1], [4.07, 1, 1]], [[.6, 1, 1]], [[1.7, 1, 1]], [[1.2, 1, 1], [3.6, 1, 1]], [[1.73, 1, 1], [2.4, 0, 1]], [[1.7, 1, 1], [1.87, 0, 1], [3.6, 1, 1]], [[1.4, 0, 2]],
  [[1.27, 0, 1], [2.6, 0, 1], [4.3, 0, 1]], [[1, 0, 1]], [[.77, 0, 1]], [[3.6, 1, 1]], [[1.27, 1, 1], [3.2, 1, 1]], [[1, 1, 1], [3, 1, 1]], [[1.4, 0, 1], [2.5, 0, 2]], [[1, 0, 1], [2.7, 0, 1], [4.6, 0, 99]], [[1.1, 1, 1]], [[1.05, 0, 2]], [[.5, 0, 1]], [[.6, 1, 1], [2.3, 1, 1], [5.6, 1, 1], [8.7, 1, 99]],
];
/** And for a dog, always the first, and a warg. */
const NIPS: typeof BLOWS = [
  [], [], [[1.5, 1, 1], [3.6, 0, 1]], [[1.3, 0, 1]], [], [], [[1.8, 0, 1]], [[1.3, 0, 1], [2.7, 0, 1]], [[1.1, 1, 1], [2.5, 1, 1]], [[1.2, 1, 1], [2.2, 0, 1]],
  [[1.6, 0, 1], [2.7, 0, 1]], [[1.5, 0, 2]], [[1.4, 0, 1], [2.4, 0, 1]], [[1.2, 1, 1], [2.1, 1, 1]], [[1.7, 1, 1]], [[1.3, 1, 1], [2, 0, 1], [4, 1, 1]], [[1.1, 1, 1], [2.1, 1, 1], [3.5, 1, 1]], [[1.4, 1, 1], [2.4, 1, 1]], [[1.8, 1, 2]],
  [[1.2, 1, 1], [2.6, 1, 1], [4.1, 1, 1]], [[1.1, 0, 1]], [[1.8, 1, 2]], [[1.3, 1, 1], [3.5, 1, 1]], [[1, 0, 1], [1.4, 1, 1], [4.1, 0, 1]], [[1.3, 1, 1], [2, 0, 1]], [[1.4, 0, 1], [2.1, 0, 1]], [], [], [[1.3, 0, 1], [2.2, 0, 1], [3.3, 0, 99]], [[.35, 1, 1], [1.2, 1, 99]],
];
export interface Join { to: number; swap: 0 | 1; /** rows: where it leaves the one and where it comes into the other */ out: number; at: number; x: number; z: number; yaw: number; off: number }
/** A long fight and what is to be known of it. open: the beats it can begin with. end: those only its end can have. holds: the last one, if the first wins and if the second does. rise: for the first and the second, whose rows show how it rolls over and gets up from its back once somebody else has killed its opponent, and which. gone: the beat in which the loser makes off instead of dying, if the first wins and if the second does. pins: in which one of them is held down. done: the row at which the winner has roared enough, for each hold. reach: from how near to how far off they go for each other. */
interface Plan { CUTS: number[]; JOINS: number[][]; LYING: number[][][]; TRACK: number[]; blows: typeof BLOWS; open: number[]; end: number[]; holds: number[]; rise: ([part: 0 | 1, from: number, to: number] | undefined)[]; gone: (number | undefined)[]; pins: number[]; done: Record<number, number>; reach: [number, number] }
const plan = (p: Plan) => {
  const next: Join[][] = p.blows.map((_, i) => p.JOINS.filter(j => j[0] === i).map(([, to, swap, out, at, x, z, yaw, off]) => ({ to, swap: swap as 0 | 1, out, at, x, z, yaw, off })));
  /** How many beats it is from each to the last hold, by beat and by which part the winner has in it. */
  const toend = p.blows.map(() => [99, 99]); p.holds.forEach((h, w) => { toend[h][w] = 0; }); for (let on = true; on;) { on = false; next.forEach((l, i) => l.forEach(j => { for (const w of [0, 1]) { const n = toend[j.to][w ^ j.swap] + 1; if (n < toend[i][w]) { toend[i][w] = n; on = true; } } })); }
  // TRACK has every fifth row, of the warg's from the start of each beat on and with its last.
  const apart = p.CUTS !== BEARS.CUTS, from = [0]; p.blows.forEach((_, i) => from.push(from[i] + Math.ceil((p.CUTS[i + 1] - p.CUTS[i] + 4) / 5)));
  return { ...p, next, toend, apart, from, /** how much more the first gives than it takes in each */ edge: p.blows.map(l => l.reduce((s, [, who, harm]) => s + (who ? -harm : harm), 0)) };
};
export type Fight = ReturnType<typeof plan>;
export const TWO = plan({ ...BEARS, blows: BLOWS, open: OPEN, end: END, holds: [HOLD], rise: [[1, CUTS[7] + 13, CUTS[7] + 51], [1, CUTS[7] + 13, CUTS[7] + 51]], gone: [], pins: [14, 15], done: { [HOLD]: ROARED }, reach: [2, 4.2] });
/** GONE: the warg has had enough and makes off. */
export const GONE = 29, PACK = plan({ ...WARGS, blows: BITES, open: [0, 1, 2, 3, 8, 9, 22], end: [26, GONE, 30], holds: [26, 30], rise: [undefined, [1, WARGS.CUTS[13] + 12, WARGS.CUTS[13] + 44]], gone: [GONE], pins: [12, 19], done: { 26: WARGS.CUTS[27] - 26, [GONE]: WARGS.CUTS[GONE] + 52, 30: WARGS.CUTS[31] - 14 }, reach: [2, 4.3] });
/** A dog and a warg. Either may give way. */
export const HOUND = plan({ ...DOGS, JOINS: DOGS.JOINS.filter(([a, b]) => a !== 25 || b !== 28) /* the same clip, which would blend with itself */, blows: NIPS, open: [0, 1, 6, 14, 18, 3, 12], end: [26, 27, 28, 29], holds: [28, 29], rise: [[0, DOGS.CUTS[20] + 14, DOGS.CUTS[20] + 40], [1, DOGS.CUTS[25] + 52, DOGS.CUTS[25] + 78]], gone: [26, 27], pins: [19, 25], done: { 26: DOGS.CUTS[26] + 84, 27: DOGS.CUTS[27] + 54, 28: DOGS.CUTS[29] - 5, 29: DOGS.CUTS[29] + 98 }, reach: [1.4, 3.7] });
export const fightOf = (e: Exchange) => e.beat?.dog ? HOUND : e.beat?.warg ? PACK : TWO;
export const joins = (beat: number, F = TWO) => F.next[beat];
/** Where someone is, or was when their body left the yard. */
export const spot = (us: Units, p: Person): V3 => p.b.gone ? [p.x, p.y, p.z] : us.at(p);
export const beatAt = (row: number, { CUTS }: Pick<Fight, 'CUTS'> = TWO) => { let i = 0; while (i < CUTS.length - 2 && row >= CUTS[i + 1]) i++; return i; };

/** What comes after a beat. won: which part the winner has, once it is settled. favour: which part should get the better of it. played: the latest beats. fits: whether there is room. roll: from 0 to 1. */
export function choose(beat: number, row: number, { won, favour, played, fits, roll }: { won?: 0 | 1; favour: 0 | 1; played: readonly number[]; fits: (j: Join) => boolean; roll: number }, { next: NEXT, toend: TOEND, edge: EDGE, end } = TWO): Join | undefined {
  let all = NEXT[beat].filter(j => j.out > row && (won === undefined ? !end.includes(j.to) : TOEND[j.to][won ^ j.swap] < 99) && fits(j)); if (!all.length) return;
  if (won !== undefined) { const near = Math.min(...all.map(j => TOEND[j.to][won ^ j.swap])); all = all.filter(j => TOEND[j.to][won ^ j.swap] === near); }
  else for (let n = played.length; n > 0; n--) { const fresh = all.filter(j => !played.slice(-n).includes(j.to)); if (fresh.length) { all = fresh; break; } if (n === 1) return; } // the longer ago the better
  const weight = all.map(j => { const edge = (j.swap ? -EDGE[j.to] : EDGE[j.to]) * (favour ? -1 : 1); return (edge > 0 ? 1 : edge ? .3 : .6) / (.3 + j.off); }); let left = roll * weight.reduce((a, b) => a + b, 0);
  return all.find((_, i) => (left -= weight[i]) < 0) ?? all.at(-1);
}
/** Where the ground of the long fight lies in the yard. */
export interface Place { x: number; z: number; yaw: number }
export const spin = (p: Place, x: number, z: number): [number, number] => { const s = Math.sin(p.yaw), c = Math.cos(p.yaw); return [p.x + x * c + z * s, p.z - x * s + z * c]; };
/** Where the first (0) or the second (1) has its back at a row of the long fight. */
export function backAt(p: Place, row: number, who: 0 | 1, F = TWO): [number, number] {
  const { TRACK, CUTS, from, apart } = F, b = apart ? beatAt(row, F) : 0, x = apart ? clamp(from[b] + (row - CUTS[b]) / 5, from[b], from[b + 1] - 1.001) : clamp(row / 5, 0, TRACK.length / 4 - 1.001), i = Math.floor(x), f = x - i, o = i * 4 + who * 2, m = (k: number) => (TRACK[k] + (TRACK[k + 4] - TRACK[k]) * f) / 100; return spin(p, m(o), m(o + 1));
}
const after = (p: Place, j: Join): Place => { const [x, z] = spin(p, j.x, j.z); return { x, z, yaw: p.yaw + j.yaw }; };
/** The beat as a cue tells it. */
export const placeOf = (e: Exchange): Place => ({ x: e.pos[0], z: e.pos[2], yaw: e.beat!.yaw });

/** How hard each bites. With the life it has left that is all that counts between a warg and another beast. */
export const BITE = { dog: 1, warg: 3, bear: 4 };
const might = (p: Person) => p.hp * BITE[p.b.animal ?? 'warg'];
/** The chance that the first beats the second, with what life both have left. */
export const odds = (a: Person, b: Person) => might(a) / (might(a) + might(b));
interface Duel { F: Fight; /** against a warg: how long they fight before one of them wins, and whether the loser makes off instead of dying */ long?: number; flees?: boolean; a: Person; b: Person; start: number; /** who plays the first and the second of the beat */ parts: [Person, Person]; at: number; tick: number; place: Place; feet: number; next?: Join; played: number[]; won?: Person; dead?: number; /** gets up alone */ rises?: Plan['rise'][number] }
export const well = (p: Person) => !(p.b.gone || p.hp <= 0 || p.state === 'fallen' || p.state === 'down');
export const fit = (us: Units, p: Person) => p.hp > 0 && !p.b.gone && !p.climb && !p.mem.hidden && !['climb', 'recovering', 'fallen', 'down', 'retreat'].includes(p.state) && !us.high(p) && !clawless(p) && !LIMBS.some(l => lost(p.wounds, l)) && !swims(us, p);
/** The last row of a beat that has to have room. */
const till = (F: Fight, beat: number) => F.gone.includes(beat) || F === HOUND && beat in F.done ? F.done[beat] : F.CUTS[beat + 1] - +F.apart;
/** Level ground, and nothing in the way, under both from one row to another, and behind them as far as a bear is long. */
function room(us: Units, p: Place, from: number, to: number, feet: number, F: Fight) {
  const n = us.sim.nav, clear = (x: number, z: number) => { const c = n.node(x, z, feet); return c >= 0 && !n.blocked[1][c] && Math.abs(n.height[c] - feet) <= .3; };
  for (let r = from; r < to + 5; r += 5) { const at = Math.min(r, to), a = backAt(p, at, 0, F), b = backAt(p, at, 1, F), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (b[0] - a[0]) / d * .8, z = (b[1] - a[1]) / d * .8; if (!clear(...a) || !clear(...b) || !clear(a[0] - x, a[1] - z) || !clear(b[0] + x, b[1] + z)) return false; } return true;
}

/** The same place, or one a step from it, where there is room from one row to another. They get there while they go from one beat to the next. */
function seat(us: Units, p: Place, from: number, to: number, feet: number, F: Fight): Place | undefined {
  for (let i = 0; i < 9; i++) { const q = i ? { ...p, x: p.x + Math.sin(i * Math.PI / 4) * .65, z: p.z + Math.cos(i * Math.PI / 4) * .65 } : p; if (room(us, q, from, to, feet, F)) return q; }
}

/** Nobody stands where two beasts roll about: whoever comes too close is shoved out of the way. */
export function shoo(us: Units, a: Person, b: Person, room = 1.15, mine?: (p: Person) => boolean) {
  const n = us.sim.nav, dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1;
  for (const p of us.list) {
    if (p === a || p === b || mine?.(p) || !well(p) || p.seat || p.climb || p.b.rb.mass() > 200 || Math.abs(p.x - a.x) > 5 || Math.abs(p.z - a.z) > 5 || Math.abs(us.feet(p) - us.feet(a)) > .5) continue;
    const u = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / l, -.3, 1.3), x = p.x - a.x - dx * u, z = p.z - a.z - dz * u, d = Math.hypot(x, z); if (d > room) continue;
    // Straight away from them, or along the wall it stands at.
    const step = .035, way = Math.atan2(x || .01, z), at = p.b.rb.translation(); for (const turn of [0, .8, -.8, 1.5, -1.5]) { const nx = at.x + Math.sin(way + turn) * step, nz = at.z + Math.cos(way + turn) * step, c = n.node(nx + Math.sin(way + turn) * .3, nz + Math.cos(way + turn) * .3, us.feet(p)); if (c < 0 || n.blocked[1][c]) continue; p.b.rb.setTranslation({ x: nx, y: at.y, z: nz }, true); break; }
  }
}

export class BearDuels {
  private on = new Map<Person, Duel>();
  busy(p: Person) { return this.on.has(p); }
  /** A dog alone with a warg, neither beaten yet nor down: it can be left for its pack to join in. */
  loose(p: Person, t: number) { const D = this.on.get(p); return !D || D.F === HOUND && !D.won && !D.dead && !D.rises && !HOUND.LYING.some(l => l.some(([a, b]) => { const row = D.at + (t - D.tick) * DUEL.rate; return row > a - 4 && row < b; })); }
  quit(us: Units, p: Person) { const D = this.on.get(p); if (D) this.part(us, D); }
  /** Looks for two that have come within reach of each other, with room to fight. */
  meet(us: Units, taken: (p: Person) => boolean) {
    const S = us.sim, t = S.tick;
    for (const a of us.list) if (a.b.animal && !this.on.has(a) && !taken(a) && t >= Number(a.mem.parted ?? 0) && fit(us, a)) for (const b of us.list) {
      const dog = a.b.animal === 'dog', F = b.type === 'zombear' && !dog ? TWO : b.type === 'warg' && !b.b.animal ? dog ? HOUND : PACK : undefined, { CUTS } = F ?? TWO; if (!F || b.side === a.side || this.on.has(b)) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < F.reach[0] || d > F.reach[1] || !fit(us, b) || (a.mem.prey !== b.id && b.mem.beast !== a.id) || Math.abs(us.feet(a) - us.feet(b)) > .3) continue;
      if (!S.shots.sees(us.at(a), us.at(b))) continue;
      // Every pair has its own way to open it and goes for each other from as far off as that begins. Only if there is no room for it, and they are close, comes another.
      const feet = us.feet(a), n = F.open.length, from = Math.floor(S.rand(a.i * 7 + b.i, 94) * n) * 2 + +(S.rand(a.i * 7 + b.i, 95) < .5); let found: Duel | undefined;
      for (let k = 0; k < (d < 2.7 ? n * 2 : 2) && !found; k += 1 + +F.apart) {
        const beat = F.open[((from >> 1) + (k >> 1)) % n], flip = !F.apart && (from + k) % 2, parts: [Person, Person] = flip ? [b, a] : [a, b], zero = { x: 0, z: 0, yaw: 0 }, wide = (r: number) => { const p = backAt(zero, r, 0, F), q = backAt(zero, r, 1, F); return Math.hypot(q[0] - p[0], q[1] - p[1]); };
        // It comes in where the two are as far apart as they are now.
        const near = (r: number) => Math.abs(wide(r) - d); let at = CUTS[beat] + 1; for (let r = at; r < CUTS[beat] + (CUTS[beat + 1] - CUTS[beat]) * .45; r++) if (near(r) < near(at) - .02) at = r; if (near(at) > .35) continue;
        const p = backAt(zero, at, 0, F), q = backAt(zero, at, 1, F), yaw = Math.atan2(q[0] - p[0], q[1] - p[1]), way = Math.atan2(parts[1].x - parts[0].x, parts[1].z - parts[0].z) - yaw, turned = spin({ x: 0, z: 0, yaw: way }, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2), place = { x: (a.x + b.x) / 2 - turned[0], z: (a.z + b.z) / 2 - turned[1], yaw: way };
        const free = seat(us, place, at, till(F, beat), feet, F); if (free) found = { F, a, b, start: t, parts, at, tick: t, place: free, feet, played: [beat] };
      }
      if (found && F.apart) { found.long = (6 + 5 * S.rand(t, a.i + 97)) * HZ; found.flees = S.rand(a.i * 31 + b.i, t + 977) < .25; }
      if (!found) continue; this.on.set(a, found); this.on.set(b, found);
      for (const p of [a, b]) { if (p.cap > 0) us.letGo(p); p.route = undefined; p.path = []; }
      this.beat(us, found); S.emit('order', a.id, `${us.name(a)} and ${us.name(b)} went for each other`, [(a.x + b.x) / 2, feet, (a.z + b.z) / 2], { other: b.id }); break;
    }
  }
  private tell(us: Units, D: Duel, from: Person, to: Person, e: Partial<Exchange>) { us.sim.exchange({ tick: us.sim.tick, from: from.b.slot, to: to.b.slot, bash: false, result: 'grapple', start: D.start, pos: spot(us, to), ...e }); }
  private beat(us: Units, D: Duel) { this.tell(us, D, ...D.parts, { bear: 'duel', pos: [D.place.x, D.feet, D.place.z], beat: { at: D.at, yaw: D.place.yaw, ...(D.F.apart && { warg: true as const }), ...(D.F === HOUND && { dog: true as const }) } }); }
  /** A blow that lands. Until the end has begun it never takes the last of anybody's life. */
  private strike(us: Units, D: Duel, who: 0 | 1, harm: number, beat: number, next: number) {
    const from = D.parts[who], to = D.parts[1 - who]; if (!well(from) || !well(to)) return; const last = harm > 9;
    // It is down and cannot get away: a foreleg goes, and at the very end sometimes the head (fateOf in view/gore.ts).
    if (D.F.holds.includes(beat) && !last && (!D.F.apart || next > 9) && us.sim.rand(D.start, from.i + 101) < .85) us.hurt(to, .01, from.id, `Torn apart by ${us.name(from)}`, 'cut', us.sim.rand(D.start, from.i + 102) < .5 ? 'armL' : 'armR', undefined, true);
    const n = last ? to.hp : Math.min(D.F.apart ? harm : harm + +(us.sim.rand(us.sim.tick, from.i + 93) < .5), to.hp - 1); if (n > 0) us.hurt(to, n, from.id, `${last || D.F.pins.includes(beat) ? 'Pinned by' : harm > 1 || !D.F.apart && beat === 30 ? 'Thrown down by' : 'Struck by'} ${us.name(from)}`, 'cut', last ? 'head' : 'body');
    this.tell(us, D, from, to, { bear: 'blow', result: 'hit' }); if (last) D.dead = us.sim.tick;
  }
  /** Whoever has next to no life left has lost; after a long fight, whoever has less of it. Against a warg the chances are what life each has left by then, times its bite. */
  private settle(us: Units, D: Duel) { if (D.won) return; const { a, b } = D; if (D.long) { if (us.sim.tick - D.start > D.long) D.won = us.sim.rand(D.start, a.i + 96) < odds(a, b) ? a : b; return; } const share = a.hp / a.maxHp - b.hp / b.maxHp; if (a.hp <= 1 || b.hp <= 1 || us.sim.tick - D.start > DUEL.longest) D.won = a.hp <= 1 && b.hp > 1 ? b : b.hp <= 1 && a.hp > 1 ? a : share >= 0 ? a : b; }
  private pick(us: Units, D: Duel, beat: number, row: number) {
    const S = us.sim, t = S.tick, { F } = D, part = (p: Person): 0 | 1 => p === D.parts[0] ? 0 : 1; this.settle(us, D);
    // Luck counts for as much as what life they have left.
    const ahead = clamp(.5 + (D.a.hp - D.b.hp) * .09, .2, .8), favour = part(S.rand(t, D.a.i + 91) < ahead ? D.a : D.b);
    const fits = (j: Join) => !!seat(us, after(D.place, j), j.at, till(F, j.to), D.feet, F);
    const gone = D.won && F.gone[+(D.won === D.b)]; if (D.flees && gone) { const off = F.next[beat].find(j => j.to === gone && j.out > row && fits(j)); if (off) return off; }
    return choose(beat, row, { won: D.won && part(D.won), favour, played: D.played.slice(-6), roll: S.rand(t, D.a.i + 92), fits }, F);
  }

  /** One tick for all of them. */
  step(us: Units) {
    const t = us.sim.tick;
    for (const D of new Set(this.on.values())) {
      const { a, b, F } = D, { CUTS, LYING, blows } = F; let row = D.at + (t - D.tick) * DUEL.rate, beat = beatAt(row, F);
      if (!D.dead && !D.rises && well(a) !== well(b)) {
        const p = well(a) ? a : b, o = p === a ? b : a, who = p === D.parts[0] ? 0 : 1;
        const RISE = F.rise[who]; if (RISE && LYING[who].some(([from, to]) => row >= from - 4 && row < to)) {
          const z = { x: 0, z: 0, yaw: 0 }, way = (q: Place, r: number, me: 0 | 1) => { const m = backAt(q, r, me, F), y = backAt(q, r, me ? 0 : 1, F); return Math.atan2(y[0] - m[0], y[1] - m[1]); }, yaw = way(D.place, row, who) - way(z, RISE[1], RISE[0]), at = spin({ x: 0, z: 0, yaw }, ...backAt(z, RISE[1], RISE[0], F)), me = backAt(D.place, row, who, F);
          D.parts = RISE[0] ? [o, p] : [p, o]; D.place = { x: me[0] - at[0], z: me[1] - at[1], yaw }; D.at = RISE[1]; D.tick = t; D.rises = RISE; D.next = undefined; this.beat(us, D); row = D.at; beat = beatAt(row, F);
        }
      }
      if (D.rises && (row >= D.rises[2] || !well(D.parts[D.rises[0]])) || !D.dead && !D.rises && (!well(a) || !well(b)) || D.dead && (!well(D.won!) || row >= (F.done[beat] ?? ROARED)) || F.gone.includes(beat) && row >= F.done[beat]) { this.part(us, D); continue; }
      // Rows since the last tick, so that no blow is missed or comes twice.
      for (const [i, [sec, who, harm]] of blows[beat].entries()) { const at = CUTS[beat] + sec * 15; if (at > row - DUEL.rate && at <= row && t > D.tick) this.strike(us, D, who, harm, beat, blows[beat][i + 1]?.[2] ?? 0); }
      if ((F.apart ? !(beat in F.done) : beat < HOLD) && !D.rises) {
        const half = (CUTS[beat] + CUTS[beat + 1]) / 2; if (!D.next && row >= half - 1) { D.next = this.pick(us, D, beat, row); if (!D.next) { this.part(us, D); continue; } }
        const j = D.next; if (j && row >= j.out) {
          const p = after(D.place, j); D.place = seat(us, p, j.at, till(F, j.to), D.feet, F) ?? p; if (j.swap) D.parts.reverse(); D.at = j.at; D.tick = t; D.next = undefined; D.played.push(j.to); row = D.at; beat = j.to; this.beat(us, D);
        }
      }
      for (const p of [a, b]) if (well(p)) this.hold(us, D, p, row, beat);
      shoo(us, a, b);
    }
  }
  private part(us: Units, D: Duel) {
    const [p, q] = D.parts; this.tell(us, D, D.won ?? p, D.won ? D.won === D.a ? D.b : D.a : q, { bear: 'part' });
    for (const p of [D.a, D.b]) { this.on.delete(p); if (D.F.apart && D.won && !D.dead && p !== D.won && well(p)) { if (p.b.animal) p.mem.fleeing = 1; else us.retreat(p); continue; } /* it has had enough */ us.root(p, DUEL.leave); p.mem.scan = 0; p.mem.prey = null; p.mem.parted = us.sim.tick + DUEL.again; /* only out of room: again as soon as there is some */ if (!D.won && !D.rises && well(D.a) && well(D.b)) p.mem.parted = us.sim.tick + 2 * HZ; if (p.b.animal) p.mem.rest = us.sim.tick + DUEL.leave; }
  }
  /** Keeps a body where its bear is drawn. */
  private hold(us: Units, D: Duel, p: Person, row: number, beat: number) {
    const o = p === D.a ? D.b : D.a, who = p === D.parts[0] ? 0 : 1, [x, z] = backAt(D.place, row, who, D.F), t = us.sim.tick;
    us.go(p, null); us.root(p); p.mem.thin = t + 2; p.path = []; p.pose = ANIM.move; p.poseT = 0; p.face = spot(us, o); us.note(p, 'fight', (D.F.apart ? D.dead : beat === 32) ? `${D.F === HOUND ? 'Standing' : 'Roaring'} over ${us.name(o)}` : `Fighting ${us.name(o)}`);
    const v = p.b.rb.linvel(), pull = (d: number) => clamp(d * 8, -5, 5); p.b.rb.setLinvel({ x: pull(x - p.x), y: v.y, z: pull(z - p.z) }, true);
  }
}
