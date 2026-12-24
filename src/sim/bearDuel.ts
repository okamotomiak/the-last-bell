// Two bears on their hind legs: the castle's and the horde's. They rise against each other, trade blows, and the one with more life left throws the other on its
// back and bites until it is dead. Both run on one clock, and the picture (view/duel.ts) follows the same one.
import type { Person, Units } from './units.ts';
import { ANIM, HZ } from './tune.ts';
import { clamp } from './math.ts';
import { LIMBS, lost } from './wounds.ts';
import { clawless } from './limbs.ts';
import { swims } from './zombear.ts';

/** Seconds of their clips in one of the battle's, and ticks: from the start to the throw, and from there until one lies, until the first bite, from bite to bite, and what each takes to part. */
export const DUEL = { pace: 1.25, over: 1.1, clinch: 384, thrown: 85, bite: 194, again: 82, leave: 140, rise: 210 };
/** When each strikes, in ticks since they rose. */
const BLOWS: [tick: number, first: boolean][] = [[212, true], [347, false]];
/** Where the two are along the line between them, by half seconds of the clip, in metres from the middle: the first and the second as they trade blows, the thrower and the thrown. */
const TRACK = {
  first: [-1.63, -1.49, -1.36, -1.13, -.96, -.62, -.55, -.52, -.78, -1.13, -1.24, -1.05, -.76, -.6, -.65, -.92, -1.07],
  second: [1.64, 1.2, 1.14, 1.21, 1.22, 1.28, 1.18, .92, .76, .67, .59, .6, .82, .96, 1.02, 1.01, .99],
  over: [-.81, -.5, -.16, .45, .99, 1.3], under: [1.1, 1.05, 1.8, 2.4, 2.49, 2.46],
};
const along = (l: number[], s: number) => { const x = clamp(s * 2, 0, l.length - 1), i = Math.min(l.length - 2, Math.floor(x)); return l[i] + (l[i + 1] - l[i]) * (x - i); };
interface Duel { a: Person; b: Person; start: number; x: number; z: number; /** from a to b */ sin: number; cos: number; /** when it was decided, and who won */ turned?: number; won?: Person; parted?: number; until?: number }

const fit = (us: Units, p: Person) => p.hp > 0 && !p.b.gone && !p.climb && !p.mem.hidden && !['climb', 'recovering', 'fallen', 'down', 'retreat'].includes(p.state) && !us.high(p) && !clawless(p) && !LIMBS.some(l => lost(p.wounds, l)) && !swims(us, p);

export class BearDuels {
  private on = new Map<Person, Duel>();
  busy(p: Person) { return this.on.has(p); }

  /** Looks for two that have come within reach of each other, with room to fight. */
  meet(us: Units, taken: (p: Person) => boolean) {
    for (const a of us.list) if (a.b.animal === 'bear' && !this.on.has(a) && !taken(a) && fit(us, a)) for (const b of us.list) {
      if (b.type !== 'zombear' || b.side === a.side || this.on.has(b)) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 2 || d > 3.5 || !fit(us, b) || (a.mem.prey !== b.id && b.mem.beast !== a.id) || Math.abs(us.feet(a) - us.feet(b)) > .3) continue;
      if (!us.sim.shots.sees(us.at(a), us.at(b))) continue;
      const sin = dx / d, cos = dz / d, x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, n = us.sim.nav, feet = us.feet(a); let room = true;
      for (let k = -8; k <= 8 && room; k++) { const c = n.node(x + sin * k * .4, z + cos * k * .4, feet); room = c >= 0 && !n.blocked[1][c] && Math.abs(n.height[c] - feet) < .3; }
      if (!room) continue;
      const S = us.sim, D: Duel = { a, b, start: S.tick, x, z, sin, cos }; this.on.set(a, D); this.on.set(b, D);
      for (const p of [a, b]) { if (p.cap > 0) us.letGo(p); p.route = undefined; p.path = []; }
      this.tell(us, D, a, b, 'duel'); S.emit('order', a.id, `${us.name(a)} and ${us.name(b)} rose against each other`, [x, feet, z], { other: b.id }); break;
    }
  }
  private tell(us: Units, D: Duel, from: Person, to: Person, bear: 'duel' | 'blow' | 'throw' | 'part') {
    us.sim.exchange({ tick: us.sim.tick, from: from.b.slot, to: to.b.slot, bash: false, result: bear === 'blow' ? 'hit' : 'grapple', bear, start: D.start, pos: bear === 'blow' ? us.at(to) : [D.x, us.feet(from), D.z] });
  }
  private strike(us: Units, D: Duel, from: Person, to: Person, n: number, how: string) { us.hurt(to, n, from.id, `${how} ${us.name(from)}`, 'cut', 'body'); this.tell(us, D, from, to, 'blow'); }

  /** One tick for all of them. */
  step(us: Units) {
    const t = us.sim.tick;
    for (const D of new Set(this.on.values())) {
      const { a, b } = D, out = (p: Person) => p.b.gone || p.hp <= 0 || p.state === 'fallen' || p.state === 'down';
      if (D.turned === undefined) {
        const age = t - D.start; for (const [at, first] of BLOWS) if (age === at && !out(a) && !out(b)) this.strike(us, D, first ? a : b, first ? b : a, 3, 'Struck by');
        if (out(a) || out(b)) { this.tell(us, D, a, b, 'part'); this.part(us, D); continue; }
        if (age >= DUEL.clinch) { D.turned = t; D.won = a.hp >= b.hp ? a : b; this.tell(us, D, D.won, D.won === a ? b : a, 'throw'); }
      }
      const won = D.won, lose = won && (won === a ? b : a);
      if (D.turned !== undefined && D.parted === undefined) {
        const age = t - D.turned; if (age === DUEL.thrown && !out(won!)) this.strike(us, D, won!, lose!, 1, 'Thrown on its back by');
        else if (age >= DUEL.bite && (age - DUEL.bite) % DUEL.again === 0 && !out(won!) && !out(lose!)) this.strike(us, D, won!, lose!, 1, 'Pinned by');
        // It holds on for a moment after the last breath.
        if (out(won!) || out(lose!) && t - lose!.since >= 34 && age > DUEL.thrown + 30) { D.parted = t; D.until = t + (out(won!) ? DUEL.rise : DUEL.leave); this.tell(us, D, won!, lose!, 'part'); }
      }
      if (D.until !== undefined && t >= D.until) { this.part(us, D); continue; }
      for (const p of [a, b]) if (!out(p)) this.hold(us, D, p, t);
    }
  }
  private part(us: Units, D: Duel) { for (const p of [D.a, D.b]) { this.on.delete(p); us.root(p, HZ / 2); p.mem.scan = 0; p.mem.prey = null; if (p.b.animal) p.mem.rest = us.sim.tick + HZ / 2; } }
  /** Keeps a body where its bear is drawn. */
  private hold(us: Units, D: Duel, p: Person, t: number) {
    const o = p === D.a ? D.b : D.a, first = p === D.a; let s: number;
    if (D.turned === undefined) s = along(first ? TRACK.first : TRACK.second, (t - D.start) / HZ * DUEL.pace);
    else { const wins = p === D.won, sign = D.won === D.a ? 1 : -1; s = wins && D.parted !== undefined ? along([1.3, 1, .5, .1, -.05, -.1], (t - D.parted) / HZ * 1.2) : along(wins ? TRACK.over : TRACK.under, (t - D.turned) / HZ * DUEL.over); s *= sign; }
    us.go(p, null); us.root(p); p.mem.thin = t + 2; p.path = []; p.pose = ANIM.move; p.poseT = 0; p.face = us.at(o); if (D.parted !== undefined && p !== D.won) p.face = [2 * p.x - o.x, p.y, 2 * p.z - o.z]; // it comes up with its back to the other
    us.note(p, 'fight', `Fighting ${us.name(o)}`);
    const v = p.b.rb.linvel(), pull = (d: number) => clamp(d * 6, -3, 3); p.b.rb.setLinvel({ x: pull(D.x + D.sin * s - p.x), y: v.y, z: pull(D.z + D.cos * s - p.z) }, true);
  }
}
