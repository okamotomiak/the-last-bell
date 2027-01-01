// "Attack that one": an order to the selected soldiers only. The Focus order is for the whole castle and stays what it was; this one goes before it.
// Whoever fights by hand walks to the target however far it is, archers go until they have it in their sights, and those who serve an engine stay
// there and aim it. Whoever turns and runs is run after, to the edge of the field. When the target is down or gone, they go back to their post. See "Commands" in DESIGN.md.
import { flyer } from './air.ts';
import type { Engine } from './engines.ts';
import { isShooter, label, type V3 } from './model.ts';
import { loaded } from './demolition.ts';
import { mountOf } from './saddle.ts';
import { reroute } from './travel.ts';
import { able, tall, type Person, type Units } from './units.ts';
import { running, SPENT } from './wind.ts';

/** Who a home soldier should shoot at first: their own order, or else the one for everybody. */
export const told = (us: Units, u: Person): string | null => (u.mem.attack as string | null | undefined) ?? us.sim.orders.target;
/** The same for a crew and its engine. */
export const toldCrew = (us: Units, e: Engine): string | null => { for (const id of e.crew) { const a = us.find(id)?.mem.attack; if (a) return a as string; } return us.sim.orders.target; };

export type Mark = { id: string; x: number; y: number; z: number; person?: Person; engine?: Engine };
function markOf(us: Units, id: string): Mark | null {
  const o = us.find(id); if (o) return o.side === 'raid' && !o.b.gone && o.state !== 'down' && o.hp > 0 ? { id, x: o.x, y: us.feet(o), z: o.z, person: o } : null;
  const e = us.sim.engines.find(id); if (!e?.alive || e.side !== 'raid' || e.b.gone) return null; const p = us.sim.pos(e.b); return { id, x: p[0], y: 0, z: p[2], engine: e };
}
/** The one this soldier was told to attack, while there is still something to attack. */
export function chased(us: Units, u: Person): Mark | null {
  if (!u.mem.attack) return null; const m = markOf(us, u.mem.attack as string);
  if (!m) { u.mem.attack = null; if (u.goal) us.go(u, null); if (u.mem.job !== 'dodge') u.mem.job = ''; return null; }
  // at a walk nobody would ever catch up. Once is enough: told to walk after that, or out of breath, he walks
  if (m.person?.state === 'retreat' && u.mem.fled !== m.id && !u.engine && !isShooter(u.type)) { u.mem.fled = m.id; u.mem.run = 1; }
  return m;
}
/** Where to run to so as to come up beside somebody who runs away, and not only to where he was: a step or two ahead of him, or his own place when there is no room there. */
export function ahead(us: Units, u: Person, o: Person): [number, number] {
  const n = us.sim.nav, x = o.x + o.vx * LEAD, z = o.z + o.vz * LEAD, c = n.node(x, z, us.feet(o)); return c >= 0 && !n.blocked[u.size][c] && us.war.comp[c] === us.war.at(u) ? [x, z] : [o.x, o.z];
}
const LEAD = .8;
/** Somebody on the move gets away from the end of the route a few centimetres at a time, which is never enough for a new one. This asks for it once he is a step off. */
export function keepUp(us: Units, u: Person) {
  const n = us.sim.nav, end = u.path.at(-1); if (!u.goal || end === undefined || u.plannedAt < 0 || Math.hypot(n.x(end) - u.goal.x, n.z(end) - u.goal.z) < u.goal.r + .6) return;
  u.plannedAt = -1; u.next = Math.min(u.next, us.sim.tick + 1);
}
/** Somewhere to walk to for it, or null when there is no way. Some engines stand beyond the edge of the yard. */
export function wayTo(us: Units, u: Person, m: Mark): V3 | null {
  const n = us.sim.nav, Y = us.sim.s.yard, off = n.cell(m.x, m.z) < 0, x = off ? Math.max(Y.x0 + 1, Math.min(Y.x1 - 1, m.x)) : m.x, z = off ? Y.z1 - .6 : m.z;
  if (m.person && off && n.cell(u.x, u.z) < 0) return [m.x, m.y, m.z]; // both of them out there
  if (m.person && !off) return us.war.at(m.person) === us.war.at(u) ? [x, m.y, z] : null;
  if (!m.engine || off) return us.war.ground(x, z) === us.war.at(u) ? [x, 0, z] : null;
  const c = us.war.beside(u, m.engine.b, [x, 0, z], c => us.war.comp[c] === us.war.at(u)); return c < 0 ? null : [n.x(c), n.height[c], n.z(c)];
}
const NEVER: Readonly<Record<string, string>> = { mason: 'Masons do not attack', villager: 'Villagers do not attack' };
/** Why this one cannot be told to attack that, or nothing when they can. */
function unfit(us: Units, u: Person, m: Mark): string | null {
  if (u.engine) return null; if (NEVER[u.type]) return NEVER[u.type]; if (loaded(u)) return 'He has the barrel in his arms'; if (flyer(u)) return 'They pick their own targets';
  if (u.type === 'griffinKnight' && mountOf(us, u)) return m.engine && !m.engine.crew.length ? 'Nobody is left at that engine' : null;
  return isShooter(u.type) || wayTo(us, u, m) ? null : us.high(u) ? 'No way down. Build stairs' : 'No way to them';
}
/** What this one goes for when shown `m`: whoever fights by hand on foot cannot reach a rider on a Dornak from below, so they go for the beast, and a vanguard climbs up to him. */
function aimOf(us: Units, u: Person, m: Mark): Mark {
  const o = m.person?.mem.ride ? us.find(m.person.mem.ride as string) : undefined; return o?.type === 'dornak' && !u.engine && !isShooter(u.type) && !flyer(u) && !mountOf(us, u) && markOf(us, o.id) || m;
}
/** An order to attack one raider or engine. Returns what to say, or null when nobody can. */
export function attack(us: Units, ids: string[], id: string, run = false): string | null {
  const S = us.sim, m = markOf(us, id); if (!m) return null; const who = us.home.filter(u => ids.includes(u.id) && u.state !== 'down' && !u.b.gone); if (!who.length) return null;
  if (!S.nav.tall && who.some(u => us.high(u))) { S.nav.tall = true; S.refresh(); }
  const why = who.map(u => unfit(us, u, aimOf(us, u, m))), go = who.filter((_, i) => !why[i]); if (!go.length) { S.emit('noway', 'bell', why[0]!, [m.x, m.y, m.z]); return null; }
  for (const u of go) { reroute(u); u.mem.into = u.mem.shun = null; u.mem.attack = aimOf(us, u, m).id; u.mem.march = u.mem.fight = u.mem.held = 0; u.mem.run = run ? 1 : 0; u.mem.fled = null; u.mem.hopx = null; u.mem.work = u.mem.mark = null; if (u.type === 'griffinKnight') { u.mem.fx = u.mem.hunts = null; u.mem.back = 0; u.mem.retry = 0; } if (u.mem.job !== 'dodge' && u.mem.job !== 'own') u.mem.job = ''; }
  return `Order: ${go.length === 1 ? label(go[0].id) : `${go.length} soldiers`} to attack ${m.person ? us.name(m.person) : label(id)}`;
}
/** Run, or walk again when all of them run already: whoever is on the way somewhere or after somebody. The order itself stays as it is. Returns whether they run now and what to say. */
export function hurry(us: Units, ids: string[]): { ids: string[]; run: boolean; said: string } | string {
  const who = us.home.filter(u => ids.includes(u.id) && able(u) && !u.engine && !flyer(u) && !tall(u) && !mountOf(us, u) && (u.mem.march || chased(us, u))); if (!who.length) return 'Send them somewhere first, then they can run';
  const run = !who.every(running), go = run ? who.filter(u => u.stamina >= SPENT) : who; if (!go.length) return 'Too tired to run';
  for (const u of go) u.mem.run = run ? 1 : 0;
  return { ids: go.map(u => u.id), run, said: `Order: ${go.length === 1 ? label(go[0].id) : `${go.length} soldiers`} to ${run ? 'run' : 'walk'}` };
}
/** Stop: they drop what they were told and take up their post right where they are. With `hold` they fight only whoever comes within reach of it. Returns what to say. */
export function stay(us: Units, ids: string[], hold: boolean): string | null {
  const S = us.sim, who = us.home.filter(u => ids.includes(u.id) && u.type !== 'villager' && u.state !== 'down' && !u.b.gone); if (!who.length) return null;
  us.ranks.leave(who);
  for (const u of who) {
    const m = u.mem; reroute(u); m.attack = null; m.march = m.fight = m.run = 0; m.held = hold ? 1 : 0; m.sent = 1; if (us.saps.recall(u)) continue; if (loaded(u) && (!m.step || m.step === 'sling')) m.prey = m.postx = null;
    if (u.type === 'griffinKnight' && mountOf(us, u)) { const g = mountOf(us, u)!; m.order = 1; m.ox = g.x; m.oz = g.z; m.oy = S.floor(g.x, g.z, us.feet(g) + .3); continue; } // out of the air as well
    if (u.engine) continue; // a crew stops being told what to aim at, and goes on working
    if (m.ride === 'air' && m.gx != null) { u.home = [+m.gx, S.floor(+m.gx, +m.gz!, us.feet(u) + .3), +m.gz!]; m.moved = 1; m.hopx = null; } // a dwarf stops where his cables put him down
    if (m.ride || u.climb || u.vault || u.leap) continue; m.hopx = null; m.moved = 1; u.home = [+u.x.toFixed(3), +us.feet(u).toFixed(3), +u.z.toFixed(3)]; m.work = null; if (u.goal) us.go(u, null); if (m.job !== 'dodge' && m.job !== 'own') m.job = '';
  }
  return `Order: ${who.length === 1 ? label(who[0].id) : `${who.length} soldiers`} to ${hold ? 'hold this spot' : 'stop here'}`;
}
