// A sword or club keeps the same cadence, reach and impact when its owner changes teams.
import { weary } from './wind.ts';
import { isBlade, label } from './model.ts';
import { ANIM } from './tune.ts';
import { AFTER } from './demolition.ts';
import { able, type Person, type Units } from './units.ts';

export function strike(us: Units, u: Person, f: Person) {
  const S = us.sim, g = isBlade(u.type), big = u.type === 'knight'; u.face = [f.x, f.y, f.z];
  us.swing(u, g ? (big ? 50 : 56) : 84, ANIM.strike, () => { const n = (u.mem.blows = ((u.mem.blows as number) ?? 0) + 1), hit = S.rand(S.tick, u.i + 50) < (g ? 0.66 : 0.3) * (u.type === 'demolitionist' ? AFTER.hits : 1) * us.combat(u).hit; if (hit) us.hurt(f, big ? 2 : 1, u.id, `Struck by ${label(u.id)}`, u.type === 'mason' ? 'blow' : 'cut'); if (f.state !== 'down') us.push(f, [f.x - u.x, 0, f.z - u.z], g ? (n % 4 === 0 ? 3.4 : 1.5) : 0.6, u.id); }, f);
}

export function raiderStrike(us: Units, u: Person, f: Person) {
  const S = us.sim, t = S.tick;
  u.face = [f.x, f.y, f.z];
  const blunt = u.type === 'zombie' || u.type === 'crew' || u.type === 'ladder';
  us.swing(u, u.type === 'warg' ? 49 : u.type === 'orc' ? 62 : 72, ANIM.strike, () => {
    const vsBlade = (u.type === 'axeman' || u.type === 'orc' ? .42 : .34) + weary(us, f).open;
    const hit = S.rand(t, u.i) < (isBlade(f.type) && able(f) ? vsBlade : .6) * us.combat(u).hit;
    if (hit) us.hurt(f, 1, u.id, `Struck by ${label(u.id)}`, blunt ? 'blow' : 'cut');
    us.push(f, [f.x - u.x, 0, f.z - u.z], .7, u.id);
  }, f);
}
