// War dogs on the loose near each other are a pack: they spare the castle's people, go for the same prey, beasts first (Units.hunt), and fight a beast together. Two to four of them get round a warg, a bear, a troll or a siege giant, which stands at bay,
// and then it goes as in bearDuel.ts: beat by beat out of a long fight (warg-pack-beats.ts, bear-pack-beats.ts), and what comes next hangs on how many dogs there are, on what was shown lately and on the room. Every beat begins and ends in one of
// two poses, all in a ring round the beast or two of them hanging on to it, so any goes with any other that begins as it ends. A dog that comes late takes the next place in the ring.
// Against a troll or a giant it is always to the death: he kills one dog after the other as long as there are two to go on, or they him.
import { beatAt, BITE, DUEL, fightOf, fit, shoo, spin, spot, well, type BearDuels, type Fight, type Place } from './bearDuel.ts';
import { letGo } from './clubs.ts';
import { unhand } from './irregulars.ts';
import type { Person, Units } from './units.ts';
import type { V3 } from './model.ts';
import { hulk } from './roster.ts';
import { ANIM, HZ, type Exchange } from './tune.ts';
import { clamp } from './math.ts';
import * as WARG from './warg-pack-beats.ts';
import * as BEAR from './bear-pack-beats.ts';
import * as TROLL from './troll-pack-beats.ts';
import * as GIANT from './giant-pack-beats.ts';

/** NEAR: metres between two dogs of a pack. FAR: how close to the beast they have to be to begin. BAY: ticks it waits for them. */
const NEAR = 10, FAR = 9, BAY = 4 * HZ, BEAST = 4;
/** Row of its beat: when the beast dies and what is torn off before that, when the dog does, and when a beast and a pack that have had enough make off. */
const END = { /** of Stands_tall: a bear that has roared after the pack gets down again as from there */ down: 58,  beast: 74, limbs: [54, 64], dog: 45, off: 74, pack: 54, /** when its dogs turn round */ round: 34, /** what one that has rolled over still needs to stand */ rise: 14 };
const book = (d: typeof WARG, end = END) => {
  const from = [0], is = (n: string) => d.NAMES.indexOf(n); d.NAMES.forEach((_, i) => from.push(from[i] + Math.ceil((d.CUTS[i + 1] - d.CUTS[i] + 4) / 5)));
  const ends = { gives: is('The_beast_gives_way'), flees: is('The_pack_gives_way'), kills: is('The_beast_dies'), falls: is('The_dog_dies'), /** another way for a dog to die, out of the ring */ thrown: is('The_thrown_dog_dies') };
  return { ...d, end, from, ...ends, tall: is('Stands_tall'), last: Object.values(ends), /** as in bearDuel.ts: the beat in which the beast dies, and a dog */ holds: [ends.kills, ends.falls], apart: true };
};
type Book = ReturnType<typeof book>;
/** The troll goes down on his hands and knees, is held there and falls on his face. A dog is trodden on, or dies as it lands. */
const HULK = { ...END, beast: 107, limbs: [84, 98], dog: 57, thrown: 82 };
export const PACKS = { warg: book(WARG), bear: book(BEAR), troll: book(TROLL, HULK), giant: book(GIANT, HULK) };
/** What the picture has to know of a long fight, of two or of a pack. */
export type Long = Pick<Fight, 'CUTS' | 'LYING' | 'holds' | 'apart'>;
export const longOf = (e: Exchange): Long => e.beat?.pack === undefined ? fightOf(e) : PACKS[e.beat.warg ? 'warg' : e.beat.hulk ?? 'bear'];

/** Where somebody's back is at a row, on that ground. */
export function backIn(K: Book, p: Place, row: number, seat: number): [number, number] {
  const b = beatAt(row, K), x = clamp(K.from[b] + (row - K.CUTS[b]) / 5, K.from[b], K.from[b + 1] - 1.001), i = Math.floor(x), m = (c: number) => { const k = (i * 5 + seat) * 2 + c; return (K.TRACK[k] + (K.TRACK[k + 10] - K.TRACK[k]) * (x - i)) / 100; }; return spin(p, m(0), m(1));
}
/** The strength of a pack is what life all of them have, once for every dog in it. */
export const packOdds = (dogs: number[], beast: number, bite: number) => { const pack = dogs.reduce((a, b) => a + b, 0) * BITE.dog * dogs.length; return pack / (pack + beast * bite); };
const kindOf = (p: Person): keyof typeof PACKS => p.type === 'troll' ? 'troll' : p.type === 'siegeGiant' ? 'giant' : p.type === 'warg' && !p.b.animal ? 'warg' : 'bear';
const biteOf = (p: Person) => p.type === 'zombear' || p.b.animal === 'bear' ? BITE.bear : BITE.warg;

interface Ring { K: Book; foe: Person; seats: (Person | undefined)[]; place: Place; feet: number; start: number; /** once they are in their places */ on: boolean; at: number; tick: number; played: number[]; long: number; flees: boolean; won?: 'pack' | 'foe'; /** what each has lost in this very fight, which its chances do not hang on */ took: Map<Person, number>; dead?: boolean; calms?: boolean }

export class PackFights {
  private packs = new Map<Person, Person[]>(); private rings = new Set<Ring>(); private on = new Map<Person, Ring>();
  busy(p: Person) { return this.on.has(p); }
  /** The dogs it runs with and itself, always in the same order, if there are any. */
  of(p: Person) { return this.packs.get(p); }
  /** Not for a fight of two: it is in one of these, or its pack is about to begin one. */
  takes(p: Person, t: number) { return this.on.has(p) || this.packs.has(p) && !(t < Number(p.mem.split)); }

  meet(us: Units, taken: (p: Person) => boolean, duels: BearDuels) {
    const S = us.sim, t = S.tick; if (t % 6) return; this.packs.clear();
    const dogs = us.list.filter(p => p.b.animal === 'dog' && well(p) && !p.mem.fleeing); if (dogs.length < 2) return;
    for (const d of dogs) { if (this.packs.has(d)) continue; const all = [d]; for (const a of all) for (const b of dogs) if (!all.includes(b) && Math.hypot(a.x - b.x, a.z - b.z) < NEAR && Math.abs(us.feet(a) - us.feet(b)) < 1.5) all.push(b); if (all.length > 1) { all.sort((a, b) => a.i - b.i); for (const p of all) this.packs.set(p, all); } }
    const free = (p: Person) => !this.on.has(p) && !taken(p) && !(t < Number(p.mem.split)) && duels.loose(p, t) && fit(us, p), seen = new Set<Person[]>();
    for (const pack of this.packs.values()) {
      if (seen.has(pack)) continue; seen.add(pack);
      for (const foe of us.list) {
        const bear = foe.type === 'zombear' || foe.b.animal === 'bear', big = foe.type === 'troll' || foe.type === 'siegeGiant'; if (!bear && (foe.type !== 'warg' && !big || foe.b.animal || foe.side === pack[0].side) || foe.mem.ride || foe.mem.holds && foe.mem.step !== 'bear' || !pack.some(d => d.mem.prey === foe.id || foe.mem.beast === d.id || duels.busy(d) && duels.busy(foe)) || !free(foe)) continue;
        const near = pack.filter(d => free(d) && Math.hypot(d.x - foe.x, d.z - foe.z) < FAR && Math.abs(us.feet(d) - us.feet(foe)) < .3 && S.shots.sees(us.at(d), us.at(foe)) && /* not through the rails of its pen */ S.nav.clear(S.nav.node(d.x, d.z, us.feet(d)), S.nav.node(foe.x, foe.z, us.feet(foe)), 1)).sort((a, b) => Math.hypot(a.x - foe.x, a.z - foe.z) - Math.hypot(b.x - foe.x, b.z - foe.z)).slice(0, 4); if (near.length < 2) continue;
        // Where there is no room for all, as many as there is room for.
        let ring: Ring | undefined; for (; near.length > 1 && !(ring = this.surround(us, foe, near, PACKS[kindOf(foe)])); near.pop()); if (!ring) { for (const p of [...near, foe]) p.mem.split = t + 2 * HZ; continue; }
        duels.quit(us, foe); foe.mem.baited = 1; if (foe.type === 'siegeGiant') { letGo(us, foe); unhand(us, foe); } /* the stone he was reaching for, or his club: he fights them with his hands */ this.rings.add(ring); for (const p of [foe, ...near]) { this.on.set(p, ring); if (p.cap > 0) us.letGo(p); p.route = undefined; p.path = []; }
        S.emit('order', near[0].id, `${near.length} war dogs went for ${us.name(foe)}`, us.at(foe), { other: foe.id }); break;
      }
    }
  }
  /** Which way the ring lies round it and who gets which place, so that they have the least way to go. */
  private surround(us: Units, foe: Person, dogs: Person[], K: Book): Ring | undefined {
    const S = us.sim, feet = us.feet(foe), row = K.CUTS[0], zero = { x: 0, z: 0, yaw: 0 }, [bx, bz] = backIn(K, zero, row, BEAST), [hx, hz] = backIn(K, zero, row, 0), ahead = Math.atan2(hx - bx, hz - bz); let best: Ring | undefined, least = Infinity;
    for (let k = 0; k < 12; k++) {
      const yaw = Math.atan2(dogs[0].x - foe.x, dogs[0].z - foe.z) - ahead + k * Math.PI / 6, [x, z] = spin({ x: 0, z: 0, yaw }, bx, bz), place = { x: foe.x - x, z: foe.z - z, yaw }; if (!this.room(us, K, place, 0, dogs.length, feet)) continue;
      const spots = [0, 1, 2, 3].map(s => backIn(K, place, row, s)), way = (d: Person, s: number) => { const turn = Math.abs(Math.atan2(Math.sin(Math.atan2(d.x - foe.x, d.z - foe.z) - Math.atan2(spots[s][0] - foe.x, spots[s][1] - foe.z)), Math.cos(Math.atan2(d.x - foe.x, d.z - foe.z) - Math.atan2(spots[s][0] - foe.x, spots[s][1] - foe.z)))); return turn * 3 + Math.abs(Math.hypot(d.x - foe.x, d.z - foe.z) - 3); };
      const seat = (left: Person[], s: number, cost: number, got: Person[]) => { if (cost >= least) return; if (!left.length) { least = cost; best = { K, foe, seats: got, place, feet, start: S.tick, on: false, at: 0, tick: S.tick, played: [], long: (9 + 8 * S.rand(S.tick, foe.i + 97)) * HZ, flees: K.flees >= 0 && foe.type !== 'zombear' && S.rand(foe.i * 31 + dogs[0].i, S.tick + 977) < .25, took: new Map() }; return; } for (const d of left) seat(left.filter(o => o !== d), s + 1, cost + way(d, s), [...got, d]); };
      const dead = (b: number) => this.room(us, K, place, b, dogs.length, feet); seat(dogs, 0, K.flees >= 0 ? 0 : 6 * +!dead(K.kills) + 6 * +!(dead(K.falls) || dead(K.thrown)), []);
    }
    return best;
  }
  /** Level ground and nothing in the way for all that take part in a beat, up to a row of it. */
  private room(us: Units, K: Book, p: Place, beat: number, dogs: number, feet: number, till = K.CUTS[beat + 1] - 1) {
    const n = us.sim.nav, clear = (x: number, z: number) => { const c = n.node(x, z, feet); return c >= 0 && !n.blocked[1][c] && Math.abs(n.height[c] - feet) <= .3; };
    for (let r = K.CUTS[beat]; r < till + 5; r += 5) { const row = Math.min(r, till), [bx, bz] = backIn(K, p, row, BEAST); if (!clear(bx, bz)) return false; for (let s = 0; s < dogs; s++) { const [x, z] = backIn(K, p, row, s), d = Math.hypot(x - bx, z - bz) || 1; if (!clear(x, z) || !clear(x + (x - bx) / d * .5, z + (z - bz) / d * .5)) return false; } } return true;
  }
  private seated(R: Ring) { let n = 0; while (R.seats[n]) n++; return n; }
  private tell(us: Units, R: Ring, from: Person, to: Person, e: Partial<Exchange>) { us.sim.exchange({ tick: us.sim.tick, from: from.b.slot, to: to.b.slot, bash: false, result: 'grapple', start: R.start, pos: spot(us, to), ...e }); }
  private beat(us: Units, R: Ring) { const pos: V3 = [R.place.x, R.feet, R.place.z]; R.seats.forEach((d, pack) => { if (d) this.tell(us, R, d, R.foe, { bear: 'duel', pos, beat: { at: R.at, yaw: R.place.yaw, ...(R.K === PACKS.warg ? { warg: true as const } : R.K === PACKS.troll ? { hulk: 'troll' as const } : R.K === PACKS.giant ? { hulk: 'giant' as const } : {}), pack } }); }); }
  /** Up to the end nobody loses the last of their life by it. */
  private hit(us: Units, R: Ring, from: Person | undefined, to: Person | undefined, why: string, harm = 1) {
    if (!from || !to || !well(from) || !well(to)) return; const last = harm > 9, n = last ? to.hp : Math.min(harm * (hulk(to.type) ? .3 : 1) /* or one dog after the other would nibble him to death, whatever has been settled */, to.hp - 1), had = to.hp; if (n > 0) us.hurt(to, n, from.id, `${why} ${us.name(from)}`, 'cut', last ? 'head' : 'body'); R.took.set(to, (R.took.get(to) ?? 0) + Math.max(0, had - to.hp)); this.tell(us, R, from, to, { bear: 'blow', result: 'hit' });
  }
  private tear(us: Units, R: Ring, from: Person | undefined, to: Person | undefined, part: 'arm' | 'leg', chance: number) { const { rand } = us.sim; if (from && to && well(from) && well(to) && us.sim.rand(R.start, from.i + 101) < chance) us.hurt(to, .01, from.id, `Torn apart by ${us.name(from)}`, 'cut', `${part}${us.sim.rand(R.start, from.i + 102) < .5 ? 'L' : 'R'}`, undefined, true); }

  private pick(us: Units, R: Ring): number | undefined {
    const S = us.sim, { K, foe, seats } = R, was = beatAt(R.at, K), pose = K.TO[was], n = this.seated(R), room = (b: number, till?: number) => this.room(us, K, R.place, b, n, R.feet, till);
    // One that has killed a dog of theirs goes on to the next: what became of them all is settled once.
    if (!R.won && K.flees < 0 && S.tick - Number(foe.mem.slew ?? -1e9) < 20 * HZ && S.tick - R.start > 3 * HZ) R.won = 'foe';
    if (!R.won && S.tick - R.start > R.long) { const life = (p: Person) => p.hp + (R.took.get(p) ?? 0); R.won = S.rand(R.start, foe.i + 96) < packOdds(seats.filter(d => !!d).map(life), life(foe), biteOf(foe)) ? 'pack' : 'foe'; }
    if (was === K.falls || was === K.thrown) return K.flees < 0 ? undefined : K.flees;
    if (R.won === 'foe' && K.flees < 0) { const b = [K.falls, K.thrown].find(b => K.FROM[b] === pose && room(b)); if (b !== undefined) return b; }
    if (R.won && pose === 'RING') { if (R.won === 'foe' && K.flees >= 0) return R.flees ? K.flees : K.falls; if (R.flees && room(K.gives, K.CUTS[K.gives] + END.off)) return K.gives; }
    if (R.won === 'pack' && pose === 'HOLD' && !R.flees) return K.kills;
    // The longer ago one was shown the better, and rather one that is made for as many dogs as there are.
    // Where there is no room for a dog to die out of this pose there may be out of the other.
    const to = R.won === 'pack' && !R.flees ? 'HOLD' : R.won ? K.flees < 0 && pose === 'RING' ? 'HOLD' : 'RING' : undefined; let all = K.NAMES.map((_, b) => b).filter(b => !K.last.includes(b) && K.FROM[b] === pose && K.NEED[b] <= n && (!to || K.TO[b] === to) && room(b));
    for (let k = Math.min(9, R.played.length); k > 0; k--) { const fresh = all.filter(b => !R.played.slice(-k).includes(b)); if (fresh.length) { all = fresh; break; } }
    const weight = all.map(b => (K.NEED[b] === n ? 3 : 1) * (K.NAMES[b] === 'Breath' || K.NAMES[b] === 'Stand-off' ? .3 : 1)); let left = S.rand(S.tick, foe.i + 92) * weight.reduce((a, b) => a + b, 0); const b = all.find((_, i) => (left -= weight[i]) < 0) ?? all.at(-1);
    // Hemmed in, they would do the same again or go round in the same two: they let go and come at him from another side.
    return b !== undefined && K.flees < 0 && (b === was || R.played.filter(o => o === b).length > 1) ? undefined : b;
  }

  step(us: Units) {
    const t = us.sim.tick;
    for (const R of this.rings) {
      const { K, foe, seats } = R; if (!R.on) { this.gather(us, R); continue; }
      let row = R.at + (t - R.tick) * DUEL.rate, beat = beatAt(R.at, K); const end = K.CUTS[beat + 1] - 1, lies = (s: number) => K.LYING[s].some(([a, b]) => row >= a - 4 && row < b + END.rise);
      seats.forEach((d, s) => { if (d && !well(d)) { this.on.delete(d); seats[s] = undefined; } });
      const live = seats.filter(d => !!d);
      // Somebody else has killed the beast or one of the two dogs no fight can do without. Whoever is on the ground gets up first.
      if (!live.length && beat !== K.flees && !(R.calms && well(foe)) || !R.dead && (!well(foe) || beat !== K.falls && beat !== K.thrown && beat !== K.flees && !R.calms && !(seats[0] && seats[1])) && !(well(foe) && lies(BEAST)) && !seats.some((d, s) => d && lies(s))) { if (beat === K.kills && K.flees < 0 && foe.wounds.some(w => w.off)) this.hit(us, R, live[0], foe, 'Torn down by', 99); /* nobody gets up from that */ this.part(us, R); continue; }
      const hits = (at: number) => { const x = K.CUTS[beat] + at; return x > row - DUEL.rate && x <= row && t > R.tick; };
      for (const [at, , from, to] of K.BITES[beat]) if (hits(at)) this.hit(us, R, from === BEAST ? foe : seats[from], to === BEAST ? foe : seats[to], from === BEAST ? 'Pinned by' : 'Bitten by');
      for (const [at, who] of K.FALLS[beat]) if (hits(at)) this.hit(us, R, foe, seats[who], 'Thrown down by');
      if (beat === K.kills) { if (hits(K.end.limbs[0])) this.tear(us, R, seats[1], foe, 'leg', .85); if (hits(K.end.limbs[1])) this.tear(us, R, seats[0], foe, 'arm', .7); if (hits(K.end.beast)) { this.hit(us, R, seats[0], foe, 'Torn down by', 99); R.dead = true; } }
      if (beat === K.falls && hits(K.end.dog) || beat === K.thrown && hits((K.end as typeof HULK).thrown)) { this.tear(us, R, foe, seats[0], 'arm', .6); this.hit(us, R, foe, seats[0], K.flees >= 0 ? 'Pinned by' : beat === K.falls ? 'Trodden down by' : 'Thrown down by', 99); if (K.flees < 0) foe.mem.slew = t; }
      const gone = row - K.CUTS[beat]; if (beat === K.gives && gone >= END.off ) { this.part(us, R); continue; }
      if (beat === K.flees && gone >= END.pack) for (const [s, d] of seats.entries()) if (d) this.leave(us, R, d, s);
      if (row >= end) {
        if (beat === K.flees && K.tall >= 0 && well(foe)) { const at = K.CUTS[K.tall] + END.down, [x, z] = backIn(K, R.place, end, BEAST), [px, pz] = backIn(K, R.place, at, BEAST); R.place = { ...R.place, x: R.place.x + x - px, z: R.place.z + z - pz }; R.at = at; R.tick = t; R.calms = true; this.tell(us, R, foe, foe, { bear: 'duel', pos: [R.place.x, R.feet, R.place.z], beat: { at, yaw: R.place.yaw, pack: BEAST } }); continue; }
        const next = R.calms ? undefined : K.last.includes(beat) && beat !== K.falls && beat !== K.thrown ? undefined : this.pick(us, R); if (next === undefined) { this.part(us, R); continue; }
        const [x, z, yaw] = K.MOVE[beat], [nx, nz] = spin(R.place, x, z); R.place = { x: nx, z: nz, yaw: R.place.yaw + yaw }; R.at = row = K.CUTS[next]; R.tick = t; R.played.push(next); beat = next; if (!R.won) this.join(us, R); this.beat(us, R);
      }
      seats.forEach((d, s) => { if (d && well(d)) this.hold(us, R, d, s, row); }); if (well(foe)) this.hold(us, R, foe, BEAST, row); this.late(us, R, row);
      for (const d of seats) if (d) shoo(us, foe, d, 1, p => this.on.get(p) === R);
    }
  }
  /** Into their places, round the beast and not through it. It turns to the one before it. */
  private gather(us: Units, R: Ring) {
    const { foe, seats, K } = R, t = us.sim.tick, all = seats.filter(d => !!d) as Person[]; if (!well(foe) || all.some(d => !well(d)) || t - R.start > BAY) { this.part(us, R); return; }
    us.go(foe, null); us.root(foe); foe.path = []; foe.face = us.at(seats[0]!); us.note(foe, 'fight', 'At bay');
    // One more has come: they share out the places anew.
    const more = (this.packs.get(all[0]) ?? []).filter(d => !this.on.has(d) && fit(us, d) && !(t < Number(d.mem.split)) && Math.hypot(d.x - foe.x, d.z - foe.z) < FAR).slice(0, 4 - all.length), ring = more.length && this.surround(us, foe, [...all, ...more], K); if (ring) { R.seats = ring.seats; R.place = ring.place; for (const d of more) this.on.set(d, R); return; }
    const there = seats.map((d, s) => this.lead(us, R, d!, s, K.CUTS[0])); if (!there[0] || !there[1]) return;
    // Whoever is not there yet comes in later.
    for (let s = 2; s < seats.length; s++) if (!there[s]) { for (const d of seats.splice(s)) if (d) this.on.delete(d); }
    R.on = true; R.start = R.tick = t; R.at = 0; const first = this.pick(us, R); if (first === undefined) { this.part(us, R); return; } R.at = K.CUTS[first]; R.played = [first]; this.join(us, R); this.beat(us, R);
  }
  /** Sends a dog to its place. True once it is there. */
  private lead(us: Units, R: Ring, d: Person, s: number, row: number) {
    const { foe } = R, [x, z] = backIn(R.K, R.place, row, s), far = Math.hypot(x - d.x, z - d.z), a = Math.atan2(d.x - foe.x, d.z - foe.z), b = Math.atan2(x - foe.x, z - foe.z), turn = Math.atan2(Math.sin(b - a), Math.cos(b - a)), way = Math.abs(turn) > .7 ? a + Math.sign(turn) * .7 : b, r = Math.abs(turn) > .7 ? 3.1 : Math.hypot(x - foe.x, z - foe.z);
    // Straight at it as long as it is not in the way, at a run, slower at the end.
    const tx = foe.x + Math.sin(way) * r - d.x, tz = foe.z + Math.cos(way) * r - d.z, off = Math.hypot(tx, tz) || 1, fast = Math.min(4.6, far * 4), v = d.b.rb.linvel(), near = (a: number, b: number) => a + clamp(b - a, -.3, .3), there = far < .8;
    us.go(d, null); us.root(d); d.path = []; d.mem.thin = us.sim.tick + 2; d.pose = ANIM.move; d.poseT = 0; d.face = there ? us.at(foe) : [d.x + tx, d.y, d.z + tz];
    d.b.rb.setLinvel({ x: near(v.x, tx / off * fast), y: v.y, z: near(v.z, tz / off * fast) }, true);
    us.note(d, 'fight', `Getting round ${us.name(foe)}`); return there;
  }
  /** Dogs of the pack that are not in it yet go and wait where the next place is. */
  private late(us: Units, R: Ring, row: number) {
    if (R.won || R.dead) return; const pack = R.seats[0] && this.packs.get(R.seats[0]), t = us.sim.tick; let s = this.seated(R); if (!pack) return;
    for (const d of pack) { const here = this.on.get(d); if (s > 3) break; if (here && !(here === R && !R.seats.includes(d)) || !fit(us, d) || Math.hypot(d.x - R.foe.x, d.z - R.foe.z) > 12) continue; const [x, z] = backIn(R.K, R.place, row, s); if (!here && us.sim.nav.node(x, z, R.feet) < 0) break; this.on.set(d, R); d.mem.late = this.lead(us, R, d, s, row) ? t : 0; s++; }
  }
  private join(us: Units, R: Ring) { for (const [d, r] of this.on) if (r === R && d !== R.foe && !R.seats.includes(d) && well(d) && Number(d.mem.late) >= us.sim.tick - 1) { const s = this.seated(R); if (s < 4 && this.room(us, R.K, R.place, 0, s + 1, R.feet)) R.seats[s] = d; } }
  private hold(us: Units, R: Ring, p: Person, s: number, row: number) {
    const [x, z] = backIn(R.K, R.place, row, s), other = s === BEAST ? R.seats.find(d => !!d) : R.foe, t = us.sim.tick; us.go(p, null); us.root(p); p.mem.thin = t + 2; p.path = []; p.pose = ANIM.move; p.poseT = 0; if (other) { p.face = spot(us, other); us.note(p, 'fight', s === BEAST ? 'Fighting a pack of war dogs' : `${R.dead ? 'Standing over' : 'Fighting'} ${us.name(R.foe)}`); }
    // Alone again it looks where it looks in the clip, to where the first dog stood.
    else { const [fx, fz] = backIn(R.K, R.place, R.K.CUTS[0], 0); p.face = [fx, p.y, fz]; }
    // Beaten dogs turn round in the clip before they are let go: so do their bodies.
    if (s !== BEAST && beatAt(R.at, R.K) === R.K.flees && row > R.at + END.round) p.face = [2 * p.x - R.foe.x, p.y, 2 * p.z - R.foe.z];
    const v = p.b.rb.linvel(), pull = (d: number) => clamp(d * 8, -7, 7); p.b.rb.setLinvel({ x: pull(x - p.x), y: v.y, z: pull(z - p.z) }, true);
  }
  /** One that has had enough. */
  private leave(us: Units, R: Ring, p: Person, seat: number) { this.tell(us, R, p, p, { bear: 'part' }); this.on.delete(p); if (seat !== BEAST) R.seats[seat] = undefined; if (p.b.animal) p.mem.fleeing = 1; else us.retreat(p); }
  private part(us: Units, R: Ring) {
    const t = us.sim.tick, { K, foe } = R, beat = beatAt(R.at, K); this.rings.delete(R); if (R.on && beat === K.gives && well(foe)) this.leave(us, R, foe, BEAST);
    for (const [p, r] of [...this.on]) { if (r !== R) continue; this.on.delete(p); if (R.on) this.tell(us, R, p, p, { bear: 'part' }); us.root(p, R.on ? DUEL.leave : 1); p.mem.scan = 0; if (p.b.animal) { p.mem.prey = null; p.mem.rest = t + DUEL.leave; } p.mem.split = t + (K.flees < 0 ? HZ : R.won ? DUEL.again : 2 * HZ); }
  }
}
