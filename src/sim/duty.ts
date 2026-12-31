// Orders and post-keeping shared by home infantry and the large creatures.
// A defensive creature can intercept an attacker, but never plans a breach
// through its own wall or tries to capture the bell.
import { chased, keepUp, wayTo } from './chase.ts';
import { able, type Person, type Units } from './units.ts';
import type { AgentState } from './tune.ts';
import { label } from './model.ts';

export const job = (us: Units, u: Person, j: string, state: AgentState, why: string) => { u.mem.job = j; us.note(u, state, why); };
export const walk = (us: Units, u: Person, x: number, z: number, r: number, why: string, fear = 1, y?: number) => us.go(u, { x, z, y, r, why }, { map: us.sim.nav.homeDanger, fear });
/** Told to fall back. An order to move takes someone off the bell again. */
export const called = (us: Units, u: Person) => us.sim.orders.stance === 'back' && !u.mem.sent && !u.mem.attack;
/** Back to their post, or to the bell when told to fall back. Returns true while there is still walking to do. */
export function post(us: Units, u: Person, why: string): boolean {
  const S = us.sim, B = us.objective(u), back = called(us, u), go = !back && !!u.mem.march, to = back ? 'Falling back to the bell' : go ? 'Moving to a new post' : 'Going back to their post'; let [x, y, z] = u.home;
  if (back) { y = B[1]; const all = us.home.filter(o => able(o) && o.type !== 'villager'), k = all.indexOf(u), a = ((k + 0.5) / all.length - 0.5) * 3.6; x = B[0] + Math.sin(a) * 1.5; z = B[2] + Math.cos(a) * 1.5; const c = S.nav.cell(x, z); if (c >= 0 && S.nav.blocked[u.size][c]) { const q = S.nav.nearestFree(c, u.size); x = S.nav.x(q); z = S.nav.z(q); } }
  const d = Math.hypot(x - u.x, z - u.z), level = !S.nav.tall || Math.abs(us.feet(u) - y) < 0.8; if (S.nav.tall ? us.war.at(u) !== us.war.ground(x, z, y) : us.perched(u)) { u.mem.march = 0; if (S.nav.tall && u.goal) us.go(u, null); job(us, u, 'post', 'guard', back ? 'No way down, fighting on from here' : why); return false; }
  if (us.war.burning(x, z, u.home[1])) { u.mem.march = 0; if (u.goal) us.go(u, null); job(us, u, 'post', 'guard', 'Waiting for the fire to die down'); return false; }
  if (d < 0.45 && level) { u.mem.march = 0; if (u.goal) us.go(u, null); job(us, u, 'post', 'guard', back ? 'Standing at the bell' : why); if (!back && u.mem.form != null) u.face = [u.x + Math.sin(Number(u.mem.form)) * 5, u.y, u.z + Math.cos(Number(u.mem.form)) * 5]; return false; }
  walk(us, u, x, z, 0.2, to, 1, y); if (u.plannedAt > 0 && !u.ok && S.tick - u.plannedAt < 100 && u.path.length < 3) { u.mem.march = 0; job(us, u, 'post', 'guard', 'The way back is blocked, standing here'); return false; }
  job(us, u, 'post', 'return', to); return true;
}

export function guardApproach(us: Units, u: Person, reach: number) {
  const own = chased(us, u), way = own && wayTo(us, u, own);
  if (own && way) { // told to attack one of them: whoever stands in arm's length on the way comes first
    const f = us.foe(u, reach, o => o.state !== 'retreat' && !o.b.animal), d = Math.hypot(own.x - u.x, own.z - u.z);
    if (f && f !== own.person) { us.go(u, null); u.face = us.at(f); us.note(u, 'fight', 'Facing ' + us.name(f)); return; }
    u.face = own.person ? us.at(own.person) : us.sim.pos(own.engine!.b); if (d > reach) { walk(us, u, way[0], way[2], own.person ? reach * .75 : .3, 'Attacking', .3); if (own.person) keepUp(us, u); } else us.go(u, null);
    us.note(u, 'fight', `Attacking ${own.person ? us.name(own.person) : label(own.id)}`); return;
  }
  const back = called(us, u), sally = us.sim.orders.sally && !back && !us.perched(u) && !u.mem.held;
  const [x, , z] = back ? us.objective(u) : u.home;
  const target = sally ? us.find(us.sim.orders.target ?? '') : undefined;
  const foe = target && target.side==='raid' && able(target) && target.state!=='retreat' &&
    us.war.at(target)===us.war.at(u) ? target : us.foe(u, sally ? 32 : 7, o => {
    if (o.state === 'retreat') return false;
    if (Math.hypot(o.x - u.x, o.z - u.z) < reach) return true;
    if (us.perched(u) || u.mem.held) return false; if (u.mem.march) return !!u.mem.fight && us.war.at(o) === us.war.at(u) && Math.hypot(o.x - u.x, o.z - u.z) < 6;
    return (sally || Math.hypot(o.x - x, o.z - z) < (back ? 3.5 : 6)) && us.war.at(o) === us.war.at(u);
  });
  u.face = foe ? us.at(foe) : null;
  if (!foe) { post(us, u, 'Watching the approach'); return; }
  if (Math.hypot(foe.x - u.x, foe.z - u.z) > reach) walk(us, u, foe.x, foe.z, reach * .75, 'Closing in', .2);
  else us.go(u, null);
  us.note(u, sally ? 'sally' : 'fight', 'Facing ' + us.name(foe));
}
