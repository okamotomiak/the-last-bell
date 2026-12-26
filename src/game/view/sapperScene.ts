// The sapper at each of the things he does, for filming: ?gallery&scene=units&only=sapper-run|post|fight|hit|fall, and after fall how many degrees to his left. The others are with everybody else's in reinforceScene.ts.
import { tip, type Show } from './show.ts';
import { ANIM, HZ, tickOf, type Exchange } from '../../sim/tune.ts';
import { bodyShape } from '../../sim/roster.ts';

/** Ticks between two of his blows: at a post and at a man. */
const CHOP = 50, FIGHT = 72;
export function sapperScene(g: Show, act: string) {
  const { r, hh } = bodyShape('sapper'), y = r + hh, dims: [number, number, number] = [r, hh, r], put = (z: number, yaw: number, f?: Parameters<Show['body']>[6]) => g.body('unit', 'sapper', 'raid', dims, [0, y, z], yaw, f);
  if (act === 'run') put(0, 90, (t, a) => { a[0] += Math.max(0, t) * 2.7 - 6; });
  else if (act === 'post') {
    g.put('post', 0, 0); const id = put(-.72, 0, (t, a) => { const u = t * HZ / CHOP; if (u > 0) a[8] = ANIM.strike + Math.min(.999, u % 1); });
    for (let i = 0; i < 12; i++) g.at((i + .55) * CHOP / HZ, 'chop', id, [0, .96, 0], 1500, g.pieces[0].id);
  } else if (act === 'fight' || act === 'hit') {
    const mine = act === 'fight', gap = 1.15, n = 5, by = g.extra.length, swings = (t: number, a: number[]) => { const u = (t - 1) * HZ / FIGHT; if (u > 0 && u < n) a[8] = ANIM.strike + Math.min(.999, u % 1); };
    const id = put(0, 0, mine ? swings : undefined); g.man('guard', 'home', 0, gap, 180, mine ? undefined : swings);
    const still = g.make().bodies.length - g.extra.length, say = (t: number, result: Exchange['result']) => g.blows.push({ tick: tickOf(t), from: still + by + +!mine, to: still + by + +mine, bash: false, result, pos: [0, 1.2, gap / 2] });
    for (let i = 0; i < n; i++) { say(1 + i * FIGHT / HZ, 'windup'); say(1 + (i + .55) * FIGHT / HZ, mine && i % 2 ? 'block' : 'hit'); if (!mine) g.at(1 + (i + .55) * FIGHT / HZ, 'hurt', id, [0, 1.2, 0]); }
  } else if (act.startsWith('fall')) { // sapper-fall90 is thrown to his left, -fall180 on to his back
    const way = +act.slice(4) * Math.PI / 180, id = put(0, 0, (t, a) => { const s = Math.max(0, t - 1), u = Math.min(1, s * s * 2.6 + s * .8); if (s > 0) { tip(a, [Math.cos(way), 0, -Math.sin(way)], 1.5 * u); a[1] -= hh * u; a[8] = ANIM.down; a[9] = 0; } });
    g.wound(1, id, 'body', 'arrow', { last: true }); g.at(1, 'down', id, [0, y, 0]);
  } else return false;
  return true;
}
