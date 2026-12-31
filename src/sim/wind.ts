// How a soldier of the castle tires. Raiders have their morale to break, the castle's people never run, so what wears them out is
// raiders close by: a thin line under steady pressure gives way in the end, and a deep one lasts. See "Tiring" in DESIGN.md.
import { clamp } from './math.ts';
import { isBow } from './model.ts';
import { HZ } from './tune.ts';
import { able, tall, type Person, type Units } from './units.ts';
import { mods, GAIN } from './veterans.ts';

/** Seconds a fresh soldier lasts with one raider in reach. */
export const LASTS: Partial<Record<Person['type'], number>> = { pikeman: 30, guard: 20, griffinKnight: 20, vanguard: 25, demolitionist: 25, mountainMage: 20, knight: 15, /** on foot */ reliefCavalry: 15, mason: 15,
  footman: 20, axeman: 15, shield: 20, captain: 25, blackKnight: 15, orc: 20, stealthGrappler: 20 };
/** Raiders this close tire them, and those a step farther off a little less. Nobody rests with one inside `rest`. */
export const NEAR = { reach: 2.2, close: 3.4, rest: 7, high: 2 };
/** Below these they are winded, and spent. */
export const WINDED = .5, SPENT = .25;
/** Seconds of standing or walking away from raiders that bring a spent soldier back to full. */
export const REST = 33;
/** In the Long Siege a handful of guards stand at the bell for hours, so they tire at half the speed. At full speed those sieges ended up to four waves sooner. */
const LONG_SHARE = .5;
/** What a charge caught on the point takes out of the arms. */
const JAR = .04, RUN = 2.6;
/** What driving a charge home takes out of a relief knight. In the saddle nothing else does. */
export const DRIVE = .1;
/** How much faster somebody told to run goes, and what a second of it takes. A fresh soldier runs some 60 m before they are spent. */
export const SPRINT = { pace: 1.6, cost: .04 };
/** Told to run and still on the way. Giants never do, and beasts are at it already. */
export const running = (u: Person) => !!u.mem.run && !!(u.mem.march || u.mem.attack) && u.pace < 1.5 && !tall(u);
const FRESH = { time: 1, spread: 1, hit: 1, open: 0 };
/** Time, spread and hit multiply like those of morale. `open` is the extra chance a blow gets past a sword arm. */
export const TIRED = { winded: { time: 1.1, spread: 1.15, hit: .95, open: .04 }, spent: { time: 1.4, spread: 1.4, hit: .7, open: .1 } } as const;

/** Whether fighting wears this one out. Shooters only ever lose theirs by running. */
export const tires = (u: { type?: string; side?: string }) => u.side === 'home' && !!u.type && Object.hasOwn(LASTS, u.type);
export const windOf = (v: number) => v < SPENT ? 'spent' : v < WINDED ? 'winded' : 'fresh';
/** How fast fighting wears them out in this yard, 0 for not at all. */
const rate = (us: Units) => us.sim.T.tiring * (us.sim.realm ? LONG_SHARE : us.sim.s.tiring ?? 1);
export const spent = (us: Units, u: Person) => rate(us) > 0 && tires(u) && u.stamina < SPENT;
export const weary = (us: Units, u: Person) => { const w = rate(us) > 0 && tires(u) ? windOf(u.stamina) : 'fresh'; return w === 'fresh' ? FRESH : TIRED[w]; };
export const jar = (us: Units, u: Person, by = JAR) => { if (tires(u)) u.stamina = clamp(u.stamina - by * rate(us) / (1 + GAIN.wind * mods(u.type, u.career).wind), 0, 1); };

/** Rest in the back ranks of a formation, as a share of rest away from raiders. Letting them step up to relieve the front was tried in
 * some sixty battles and lost walls sooner: every rank ended up spent, and it takes fresh points behind the first to stop a charge. */
const SCREEN = .25;
/** How far ahead of somebody in formation, and how far to the left, somebody else in it stands. */
const from = (u: Person, o: Person): [number, number] => { const s = Math.sin(Number(u.mem.form)), c = Math.cos(Number(u.mem.form)), dx = o.x - u.x, dz = o.z - u.z; return [dx * s + dz * c, dx * c - dz * s]; };
/** A comrade in the same formation stands right before them and takes the worst of it. */
const screened = (us: Units, u: Person) => u.mem.form != null && us.home.some(o => { if (o === u || o.mem.form !== u.mem.form || !able(o)) return false; const [f, a] = from(u, o); return f > .5 && f < 1.6 && Math.abs(a) < .6; });

/** Raiders pressing on them, 0 when one is about but none is close, -1 when none is. A wall or a shut gate between keeps them off. */
function press(us: Units, u: Person): number {
  const kept = screened(us, u); let n = 0, about = false;
  for (const o of us.list) {
    if (o.side === u.side || o.b.gone || o.hp <= 0 || o.state === 'down' || o.state === 'retreat' || o.mem.hidden) continue;
    const d = Math.hypot(o.x - u.x, o.z - u.z); if (d >= NEAR.rest || Math.abs(us.feet(o) - us.feet(u)) > NEAR.high) continue;
    if (!us.sim.shots.sees(us.at(u), us.at(o))) continue;
    about = true; if (d < (kept ? NEAR.reach : NEAR.close)) n += d < NEAR.reach ? 1 : .6;
  }
  return n ? Math.min(n, 3) : !about ? -1 : kept ? -SCREEN : 0;
}
/** Once a tick for everybody who walks. `pace` is how fast they are going. */
export function tire(us: Units, u: Person, pace: number) {
  const T = rate(us); let by: number;
  if (!tires(u) || !T) by = pace > (T && u.side === 'home' && isBow(u.type) ? RUN : 1.4) ? -.022 : .03;
  else {
    if (u.mem.press === undefined || us.sim.tick % 6 === u.i % 6) u.mem.press = press(us, u);
    const n = Number(u.mem.press);
    by = n > 0 && u.mem.ride ? 0 : n > 0 ? -T * (.35 + .65 * n) / (LASTS[u.type]! * (1 + GAIN.wind * mods(u.type, u.career).wind)) : pace > RUN ? -.022 : n < 0 ? -n / REST : 0;
  }
  if (running(u) && pace > 1.4) { by = Math.min(by, -SPRINT.cost); u.mem.ran = 1; }
  u.stamina = clamp(u.stamina + by / HZ, 0, 1); if (u.mem.run && u.stamina < SPENT) u.mem.run = 0;
  if (!tires(u) && !u.mem.ran) return;
  const step = Math.round(u.stamina * 10) / 10;
  if (step !== (u.mem.wind ?? 1)) { u.mem.wind = step; us.sim.wind({ tick: us.sim.tick, id: u.id, v: step }); }
}
