// Out past the back edge of the yard. Trebuchets and the people who work them stand there, and no routes are planned on that ground:
// whoever goes walks to the edge, and straight on from it. engines.ts does the steps (lead), and wrecks an engine out there.
import { footing } from './air.ts';
import { chased } from './chase.ts';
import { called, walk } from './duty.ts';
import { label, isShooter, type V3 } from './model.ts';
import { POINT } from './pikes.ts';
import { CAMP } from './tune.ts';
import { reroute } from './travel.ts';
import { able, type Person, type Units } from './units.ts';

/** On the ground behind the yard that our own can go to. */
export const inCamp = (us: Units, x: number, z: number) => { const Y = us.sim.s.yard; return us.sim.nav.cell(x, z) < 0 && x > Y.x0 + .6 && x < Y.x1 - .6 && z > Y.z1 - .5 && z < Y.z1 + CAMP; };
/** The spot at the edge where somebody steps out to get there. */
export const edge = (us: Units, x: number): [number, number] => { const Y = us.sim.s.yard; return [Math.max(Y.x0 + 1, Math.min(Y.x1 - 1, x)), Y.z1 - .6]; };
const ours = (us: Units, u: Person, x: number) => us.war.ground(...edge(us, x)) === us.war.at(u);
/** How far from their place out there they go for somebody by themselves. */
const WATCH = 5;

/** Takes somebody out past the edge, to whom they were told to attack or to their post, and keeps them there. True while they are on the way. */
export function venture(us: Units, u: Person, due: boolean): boolean {
  if (u.engine || us.perched(u)) return false; const S = us.sim, out = S.nav.cell(u.x, u.z) < 0, bow = isShooter(u.type), own = chased(us, u), o = own?.person;
  if (own && !bow && !o) return false; // an engine: the guards see to that
  let to: [number, number, number] | null = null, why = '';
  if (own && o && !bow) { if (inCamp(us, o.x, o.z)) { to = [o.x, o.z, u.type === 'pikeman' && o.state !== 'retreat' ? POINT - .6 : .9]; why = `Attacking ${us.name(o)}`; } }
  else if (!called(us, u) && inCamp(us, u.home[0], u.home[2])) {
    const near = out && !bow && !u.mem.held && (!u.mem.march || u.mem.fight) ? us.list.filter(k => k.side === 'raid' && able(k) && !k.b.animal && !k.mem.hidden && k.state !== 'retreat' && !us.perched(k) && Math.hypot(k.x - u.home[0], k.z - u.home[2]) < WATCH).sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z))[0] : undefined;
    to = near ? [near.x, near.z, u.type === 'pikeman' ? POINT - .6 : .9] : [u.home[0], u.home[2], .3]; why = near ? `Going for ${us.name(near)}` : u.mem.march ? 'Moving to a new post' : 'Going back to their post';
  }
  else if (out && !own && u.z > S.s.yard.z1 - .5 && !(S.orders.sally && S.engines.outside(u))) { const [x, z] = edge(us, u.x); to = [x, z - .6, .3]; why = 'Coming back in'; } // done out there
  if (!to) return false;
  // whoever gets in the way comes first
  if (us.foe(u, 1.3, k => k.state !== 'retreat' || k === o)) { if (out) S.engines.venture(u, [u.x, u.z, 1]); else if (u.goal) us.go(u, null); return false; }
  if (!out) {
    const [x, z] = edge(us, to[0]); if (!ours(us, u, x)) { us.note(u, 'guard', 'No way out to them'); return false; }
    if (Math.hypot(x - u.x, z - u.z) > 1.6) { u.face = null; u.mem.job = 'post'; if (due) walk(us, u, x, z, .8, why, .5); us.note(u, 'sally', why); return true; }
  }
  S.engines.venture(u, to); if (Math.hypot(to[0] - u.x, to[1] - u.z) <= to[2] + .1) { if (u.goal) us.go(u, null); return false; }
  u.face = null; u.mem.job = 'post'; us.note(u, 'sally', why); return true;
}
/** Sends soldiers to posts out there. Each gets a place of their own, clear of engines. Returns how many go. */
export function marchOut(us: Units, who: Person[], x: number, z: number): number {
  const taken = us.home.filter(u => !who.includes(u) && u.state !== 'down' && !u.b.gone).map(u => u.home); let sent = 0; us.ranks.leave(who);
  const spots: V3[] = []; for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) { const px = x + i, pz = z + j; if (inCamp(us, px, pz)) spots.push([px, 0, pz]); }
  const far = (p: V3) => Math.hypot(p[0] - x, p[2] - z); spots.sort((a, b) => far(a) - far(b) || a[0] - b[0] || a[2] - b[2]);
  for (const u of who) {
    if (!ours(us, u, x)) continue;
    const p = spots.find(p => taken.every(h => Math.hypot(h[0] - p[0], h[2] - p[2]) >= .95) && Math.abs(footing(us, u, p[0], p[2], 6, .5, .3) ?? 9) < .3); if (!p) continue;
    u.home = [+p[0].toFixed(3), 0, +p[2].toFixed(3)]; taken.push(u.home); reroute(u, u.home); us.quit(u); u.mem.moved = u.mem.sent = u.mem.march = 1; u.mem.work = u.mem.mark = null; if (u.mem.job !== 'dodge') u.mem.job = ''; sent++;
  }
  if (sent) us.sim.emit('moved', 'bell', `Order: ${sent === 1 ? label(who[0].id) : `${sent} soldiers`} out to the camp`, [x, 0, z]); return sent;
}
