// Orders one after another: Shift with a right click. Soldiers who are busy with an order keep the new one for later, and take it up once all of them have
// done the one before. Any order without Shift goes before the whole line and ends it. See "Commands" in DESIGN.md.
import type { Command } from './tune.ts';
import { HZ } from './tune.ts';
import { chased } from './chase.ts';
import { loaded } from './demolition.ts';
import { burrowed } from './sapping.ts';
import { mountOf } from './saddle.ts';
import { able, type Person } from './units.ts';
import type { Simulation } from './sim.ts';

export type Leg = Extract<Command, { type: 'move' | 'attack' | 'blast' }>;
/** People who go from one order to the next together. `legs[0]` is what they are doing now. */
interface Line { ids: string[]; legs: Leg[]; /** when they began that */ since: number; /** when most of them had done it */ most: number }
/** Orders one line can hold, and seconds the last few have to catch up with the others before those go on. */
export const LEGS = 12, WAITS = 6;

/** The same place or the same raider again, now at a run: the second half of a double click. */
const again = (a: Leg | undefined, b: Leg) => !!a && 'run' in b && !!b.run && a.type === b.type && (a.type === 'move' && b.type === 'move' ? Math.hypot(a.x - b.x, a.z - b.z) < 2.5 : 'id' in a && 'id' in b && a.id === b.id);

export class Lines {
  private readonly sim: Simulation;
  private list: Line[] = [];
  /** The last order each of them was given, so that a line can begin with what they are at. */
  private last = new Map<string, Leg>();
  constructor(sim: Simulation) { this.sim = sim; }

  private busy(u: Person): boolean {
    const m = u.mem; if (m.march || m.delve || burrowed(u) || m.hopx != null || m.nx != null || (m.prey && loaded(u)) || (u.type === 'demolitionist' && m.step) || chased(this.sim.units, u)) return true;
    return u.type === 'griffinKnight' && !!mountOf(this.sim.units, u) && (!!m.order || (m.fx != null && !m.hunts && !m.back));
  }
  private men(ids: string[]) { return this.sim.units.home.filter(u => ids.includes(u.id) && able(u)); }
  /** Tells the screen what these people have before them, the present order first. None at all: they went by an order without Shift again. */
  private tell(l: Line) { this.sim.emit('queue', l.ids[0], '', this.sim.units.find(l.ids[0])?.home ?? [0, 0, 0], { queue: { ids: l.ids, legs: l.legs } }); }

  /** They were told something else, all of them when no names are given: whatever was still to come is off. */
  off(ids?: string[], now?: Leg) {
    for (const l of [...this.list]) {
      const out = ids ? l.ids.filter(i => ids.includes(i)) : l.ids; if (!out.length) continue; l.ids = l.ids.filter(i => !out.includes(i)); if (!l.ids.length) this.list.splice(this.list.indexOf(l), 1);
      this.tell({ ...l, ids: out, legs: [] });
    }
    if (!ids) this.last.clear(); else for (const i of ids) if (now) this.last.set(i, now); else this.last.delete(i);
  }
  /** They run from now on, or walk again: what they are at and all they were told to do after it. */
  hurry(ids: string[], run: boolean) {
    const pace = (g: Leg): Leg => { if (g.type === 'blast') return g; const { run: _, ...rest } = g; return (run ? { ...rest, run: true } : rest) as Leg; };
    for (const l of this.list) if (l.ids.some(i => ids.includes(i))) { l.legs = l.legs.map(pace); this.tell(l); }
    for (const i of ids) { const g = this.last.get(i); if (g) this.last.set(i, pace(g)); }
  }
  /** Keeps an order for later. False when nobody has anything to finish first, so it can be done at once. */
  add(ids: string[], leg: Leg): boolean {
    const men = this.men(ids), names = men.map(u => u.id); if (!men.length) return false; const old = this.list.filter(l => l.ids.some(i => names.includes(i)));
    if (!old.length && (!men.some(u => this.busy(u)) || again(this.last.get(names[0]), leg))) return false; const { then: _, ...plain } = leg, next = plain as Leg, left = new Set(names);
    for (const l of old) { // whoever is not selected now goes on with the line as it was
      const mine = l.ids.filter(i => left.has(i)); for (const i of mine) left.delete(i); let to = l; if (mine.length < l.ids.filter(i => this.men([i]).length).length) { l.ids = l.ids.filter(i => !mine.includes(i)); to = { ...l, ids: mine, legs: [...l.legs] }; this.list.push(to); }
      if (to.legs.length > 1 && again(to.legs.at(-1), next)) { to.legs[to.legs.length - 1] = next; this.tell(to); continue; }
      if (to.legs.length > LEGS) { this.sim.emit('noway', 'bell', 'They cannot remember any more orders', 'x' in leg ? [leg.x, leg.y, leg.z] : this.sim.units.find(mine[0])!.home); continue; } to.legs.push(next); this.tell(to);
    }
    if (left.size) { const rest = names.filter(i => left.has(i)), first = rest.map(i => this.last.get(i)).find(Boolean) ?? null, l: Line = { ids: rest, legs: first ? [first, next] : [next, next], since: this.sim.tick, most: 0 }; this.list.push(l); this.tell(l); }
    return true;
  }
  /** Lets those go on who are done. */
  step(give: (leg: Leg) => void) {
    const t = this.sim.tick; if (!this.list.length || t % 6) return;
    for (const l of [...this.list]) {
      const men = this.men(l.ids); if (!men.length) { this.list.splice(this.list.indexOf(l), 1); this.tell({ ...l, legs: [] }); continue; } if (t - l.since < 12) continue;
      const still = men.filter(u => this.busy(u)).length; if (still * 2 >= men.length) l.most = 0; else if (!l.most) l.most = t; if (still && (!l.most || t - l.most < WAITS * HZ)) continue;
      l.legs.shift(); const next = l.legs[0]; l.since = t; l.most = 0; if (l.legs.length < 2) this.list.splice(this.list.indexOf(l), 1); const ids = men.map(u => u.id); this.tell({ ...l, ids });
      if (!next) continue; const go = { ...next, ids }; for (const i of ids) this.last.set(i, go); give(go);
    }
  }
}
