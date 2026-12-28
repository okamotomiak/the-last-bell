// What the raiders' engines are for, each in its own way, as in a real siege: trebuchets strip the cover off a wall and then pound one stretch of it,
// catapults keep the defenders' heads down and break what they hide behind, and all of them clear the place a siege tower is making for.
import { docks, isBow, label, type V3 } from './model.ts';
import { isPiece, isRoof, isWooden, type Body } from './sim.ts';
import type { Engine, Engines } from './engines.ts';
import type { Person } from './units.ts';

export interface Mark { b: Body | null; p: V3 }
/** What a catapult throws at, over and over: people, what shelters them, and now and then the wall. */
const ROUND = ['folk', 'cover', 'folk', 'wall'] as const;
/** Metres: how far from where a tower will dock its friends clear the wall, how far from it a trebuchet leaves the wall alone, and how close to it nobody throws stones once it is there. */
export const CLEAR = 4.5, SPARE = 6, DOCKED = 3.5;
/** Metres behind the front of the wall that still count as manning it. Those who wait further back are out of sight, unless they stand up high. */
const MANNED = 4;
/** Shots at the battlements of one stretch of a castle before the wall itself is next, and how far along they count as the same stretch. */
const STRIP = 4, STRETCH = 5;
const flat = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[2] - b[2]);

export class Siegecraft {
  private E: Engines;
  /** The stretch of wall all trebuchets work on, and the shots its battlements have had. */
  private stretch: V3 | null = null; private stripped = 0;
  private said = new Map<string, string>();
  constructor(E: Engines) { this.E = E; }
  private get S() { return this.E.sim; }

  /** Where a siege tower is going to let its ramp down, and whether it is as good as there. */
  landing(): { e: Engine; to: V3; there: boolean } | null {
    for (const e of this.E.list) { const c = e.course; if (e.side === 'raid' && e.alive && docks(e.type) && c && c.phase !== 'idle' && c.phase !== 'done' && !this.E.lame(e)) return { e, to: c.to, there: c.phase === 'work' || c.left < DOCKED }; }
    return null;
  }
  /** People near the ramp come first, for everybody who shoots at people. */
  escort<T extends Mark>(L: T[], near = this.landing()): T[] { return near ? [...L.filter(m => flat(m.p, near.to) < CLEAR), ...L.filter(m => flat(m.p, near.to) >= CLEAR)] : L; }
  private tell(e: Engine, about: string, what: string, why: string) { if (this.said.get(e.id) === about) return; this.said.set(e.id, about); this.S.emit('reroute', e.id, `${label(e.id)} ${what}`, this.S.pos(e.b), { inferred: why }); }

  /** How far along the way from an engine to the bell something is. */
  private deep(e: Engine) { const at = this.S.pos(e.b), B = this.S.s.bell, L = flat(B, at) || 1; return (p: V3) => ((p[0] - at[0]) * (B[0] - at[0]) + (p[2] - at[2]) * (B[2] - at[2])) / L; }
  /** Those who man the wall. Without a wall that is everybody. */
  private manning(e: Engine, standing: Body[], folk: Mark[]): Mark[] {
    const S = this.S, deep = this.deep(e), front = standing.length ? Math.min(...standing.map(b => deep(S.pos(b)))) : Infinity;
    return folk.filter(m => { const u = m.b && S.units.of(m.b); return deep(m.p) < front + MANNED || (!!u && S.units.feet(u) > 1.2); });
  }
  /** Roofs, hoardings, timber shields and whatever else stands breast high in front of somebody on a wall. The more people it shelters, the better. */
  private cover(e: Engine, standing: Body[], home: Person[], given: (b: Body) => boolean): (Mark & { s: number })[] {
    const S = this.S, U = S.units, at = S.pos(e.b), deep = this.deep(e), all = standing.map(b => ({ b, p: S.pos(b) })), front = Math.min(...all.map(a => deep(a.p))), men = home.map(u => ({ p: U.at(u), feet: U.feet(u), bow: isBow(u.type) })), out: (Mark & { s: number })[] = [];
    for (const { b, p } of all) {
      if (!isPiece(b) || b.parent || given(b)) continue; const roof = isRoof(b), board = b.type === 'merlon' && !b.fitting;
      const under = men.filter(m => Math.hypot(m.p[0] - p[0], m.p[2] - p[2]) < (roof ? 2.2 : 1.6) && (roof ? m.feet < p[1] : p[1] > m.feet && p[1] < m.feet + 1.6)), ledge = !roof && !board && under.some(m => m.bow && m.feet > 1.2);
      // a roof over nothing, far behind the wall, is not worth a stone
      if (!(ledge || ((roof || board) && (under.length || deep(p) < front + 5))) || (e.spec?.hot && !isWooden(b))) continue;
      out.push({ b, p, s: (roof ? 2 : 1) + Math.min(4, under.length) + (e.near && flat(e.near, p) < 1.5 ? 2 : 0) - flat(p, at) * 0.05 });
    }
    return out.sort((a, b) => b.s - a.s);
  }
  /** The battlements of a castle that came ready built, on the stretch that is being worked on or where people stand behind them. */
  private merlons(home: Person[], round: V3 | null): (Mark & { s: number })[] {
    const U = this.S.units, men = home.filter(u => U.feet(u) > 1.2).map(u => U.at(u));
    return (this.S.fortress?.merlons() ?? []).filter(p => !round || flat(p, round) < STRETCH).map(p => ({ b: null, p, s: men.filter(m => flat(m, p) < 1.8).length - (round ? flat(p, round) * 0.1 : 0) })).filter(m => round || m.s > 0).sort((a, b) => b.s - a.s);
  }

  /** Off with the cover first, then one stretch of wall until it is down. A gap grows from there. */
  trebuchet(e: Engine, standing: Body[], home: Person[], given: (b: Body) => boolean, walls: Mark[], reach: (p: V3) => boolean): Mark[] {
    const tower = this.landing(), clear = (m: Mark) => !tower || flat(m.p, tower.to) > SPARE, ready = (m: Mark) => reach(m.p) && !(tower?.there && flat(m.p, tower.to) < DOCKED);
    const face: Mark[] = [...walls, ...(this.S.fortress?.targets(this.S.pos(e.b), false) ?? [])].filter(m => reach(m.p)), away = face.filter(clear), wall = away.length ? away : face.filter(ready);
    if (!this.stretch || !wall.some(m => flat(m.p, this.stretch!) < STRETCH)) { this.stretch = wall[0]?.p ?? null; this.stripped = 0; }
    const at = this.stretch, cover = this.escort(this.cover(e, standing, home, given).filter(ready), tower);
    const top = at && this.S.fortress && !e.spec?.hot && this.stripped < STRIP ? this.merlons(home, at).filter(ready) : [];
    if (cover.length || top.length) return [...cover.slice(0, 4), ...top.slice(0, 2), ...this.on(wall, at).slice(0, 2)];
    if (wall.length && e.shots) this.tell(e, 'wall', 'turns on the wall itself', 'There is no cover left on it worth a stone. The crew pounds one stretch until it gives way');
    return this.on(wall, at).slice(0, 5);
  }
  /** Nearest to the stretch first. Which of two neighbours is up to how good a mark it is. */
  private on(wall: Mark[], at: V3 | null) { return at ? wall.map((m, i) => ({ m, s: Math.round(flat(m.p, at) / 1.2) * 100 + i })).sort((a, b) => a.s - b.s).map(x => x.m) : wall; }
  /** A trebuchet has thrown at this. */
  thrown(e: Engine, to: V3) { if (e.type === 'trebuchet' && this.stretch && to[1] > 1.5 && flat(to, this.stretch) < STRETCH) this.stripped++; }

  /** Too light to bring a good wall down: it makes the wall a bad place to stand. */
  catapult(e: Engine, standing: Body[], folk: Mark[], home: Person[], given: (b: Body) => boolean, walls: Mark[], reach: (p: V3) => boolean): Mark[] {
    folk = this.manning(e, standing, folk);
    const tower = this.landing(), ready = (m: Mark) => reach(m.p) && !(tower?.there && flat(m.p, tower.to) < DOCKED);
    const by = { folk: () => this.escort(folk.filter(ready), tower).slice(0, 3), cover: () => this.escort([...this.cover(e, standing, home, given), ...this.merlons(home, null)].filter(ready), tower).slice(0, 3), wall: () => [...walls, ...(this.S.fortress?.targets(this.S.pos(e.b), false) ?? [])].filter(ready).slice(0, 3) };
    const turn = ROUND[(e.shots + e.i) % ROUND.length];
    if (tower && !tower.there && folk.some(m => flat(m.p, tower.to) < CLEAR)) this.tell(e, tower.e.id, `clears the way for ${label(tower.e.id)}`, 'Whoever stands where the ramp will come down is shot at first');
    // with nothing to break in front of them, that stone goes at the wall as well
    return [turn, ...(turn === 'cover' ? ['wall'] : []), 'folk', 'cover', 'wall'].filter((k, i, L) => L.indexOf(k) === i).flatMap(k => by[k as keyof typeof by]());
  }
}
