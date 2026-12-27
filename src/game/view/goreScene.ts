// The ways to die that ?gallery&scene=gore shows. Kept apart from the page so that tests can stand on it.
import { ACT, GOLEM_POSE } from '../../sim/golem.ts';
import type { V3 } from '../../sim/model.ts';
import { hash } from '../../sim/math.ts';
import { ANIM } from '../../sim/tune.ts';
import type { Harm, Wound } from '../../sim/wounds.ts';
import { fateOf, type Fate } from './gore.ts';
import { tip, type Show } from './show.ts';
import { HZ, tickOf, type BodyMeta } from './types.ts';
import { topple } from './wallFall.ts';

/** One way to die per spot, two rows of five from x = -6, a second and a half in. Needs &gore. &only=0..9 stages one alone, and 10..26 one on a dwarf. */
export function goreScene(g: Show, only: string | null) {
  const at = 1.5; for (let i = 0; i < 5; i++) g.put('block', 6, -1.6); const first = g.make().bodies.length; // a wall to be shot off
  const doom = (i: number, victim: BodyMeta['type'], by: 'rock' | 'log' | 'fall' | 'knight' | 'troll' | 'warg' | 'ballista' | 'golem', part: Wound['part'], how: Harm, want: (f: Fate, slot: number) => unknown, /** degrees he is turned away from whoever strikes him */ turned = 0) => {
    if (only ? +only !== i : i > 9) return;
    const x = -6 + (i % 5) * 3, z = i < 5 ? 0 : 6, when = { t: at }, high = by === 'fall' ? 3.5 : 0, slot = first + g.extra.length;
    const front = by === 'warg' ? 1.3 : by === 'troll' ? 1.75 : 1.08, T = by === 'warg' ? 49 / HZ : by === 'troll' ? 103 / HZ : 72 / HZ;
    const id = g.man(victim, 'raid', x, z, turned, (t, a) => {
      const s = Math.max(0, t - when.t), u = Math.min(1, by === 'log' ? s * s * 3 + s * 0.8 : by === 'rock' && part === 'body' ? s * s * 9 + s : by === 'warg' ? 0.05 * s + 0.62 * s ** 3 : s * s * 3.4 + s * 0.9); const over = high ? topple(s) : undefined, lean = over ? -over[0] : (by === 'log' ? 1.5 : -1.5) * u; tip(a, i === 1 ? [-0.5, 0, -0.87] : i === 2 ? [-0.6, 0, 0.8] : i === 4 ? [-0.9, 0, -0.44] : [1, 0, 0], lean); const lower = 0.6 * (1 - Math.cos(lean)); a[1] -= lower; if (by === 'log') a[2] -= 0.95 * (1 - Math.exp(-2.6 * s)); if (over) { a[1] = over[1]; a[2] += over[2]; }
      if (by === 'troll') { const f = Math.min(s, 0.97), slide = 0.5 * (1 - Math.exp(-4 * Math.max(0, s - 0.97))); a[2] -= 4.2 * f + slide; a[1] += Math.max(0, 4.5 * f - 4.9 * f * f) + 0.25 * Math.sin(Math.PI * Math.min(1, s)); } // clubs send people flying in a real siege
      if (s > 0) { a[8] = 9; a[9] = 0; }
    }, high);
    let killer = '', kind: BodyMeta['kind'] = 'unit', why = '';
    // off the head it glances aside; off a body it settles, then rolls away
    if (by === 'rock') { kind = 'boulder'; why = 'Struck by a rock'; const head = part === 'head'; killer = g.body(kind, undefined, 'home', [0.36, 0.36, 0.36], [x, 12, z], 0, (t, a) => { const s = t - when.t, m = Math.max(0, s), roll = head ? (i === 1 ? 1.7 : 1.55) * (1 - Math.exp(-6 * m)) : 2.15 * (1 - Math.exp(-1.8 * Math.max(0, m - 0.45)));
      a[1] = s < 0 ? 2.11 - 9 * s : head ? Math.max(0.36, 2.11 - 6 * m - 4.9 * m * m) : Math.max(0.36, Math.max(roll < 0.8 ? 0.36 + 0.12 * Math.sqrt(1 - (roll / 0.8) ** 2) : 0, 2.11 - 6.4 * m - 4.9 * m * m)); /* off a head away from the shield arm if there is one, off a chest over the arm it broke, clear of the face */ const way = i === 1 || !head ? -1 : 1; a[0] += way * roll; if (!head) a[2] -= 0.15 * Math.min(1, m * 4); tip(a, [0, 0, way], -roll / 0.36); }); }
    else if (by === 'log') { kind = 'log'; why = 'Crushed by a rolling log'; killer = g.body(kind, 'post', 'home', [0.2, 1.1, 0.2], [x, 0.2, z + 0.3], 0, (t, a) => { const s = t - when.t, d = s < 0 ? s * 5 : 2.3 * (1 - Math.exp(-2.5 * s)) - .14 * (1 - Math.exp(-30 * s)) * Math.exp(-7 * s); /* checked for a moment by the shins it takes away */ a[2] -= d; a[1] += 0.07 * Math.min(1, Math.max(0, (d - 0.6) * 2)) * Math.min(1, Math.max(0, (2.1 - d) * 3)); tip(a, [0, 0, 1], Math.PI / 2); tip(a, [1, 0, 0], -d / 0.2); }); }
    else if (by === 'ballista') { kind = 'engine'; why = 'Hit by a bolt'; killer = g.engine('ballista', 'home', x, z + 6, 180, (t, a) => { a[8] = t < when.t - 0.12 ? 1 : 0; }); g.body('bolt', undefined, 'home', [0.05, 1.3, 0.05], [x, 1.05, z], 0, (t, a) => { const s = t - when.t, on = Math.min(1, Math.max(0, s / .2)), q = Math.max(0, s - .2); a[2] -= Math.max(-5, Math.min(.2, s) * 30 - 1.45); /* its point is at the chest as it kills, not its middle */ a[1] -= .8 * on; tip(a, [1, 0, 0], -Math.PI / 2 - .42 * on * on + .13 * Math.exp(-3.2 * q) * Math.sin(48 * q)); /* it ends up in the ground behind him and shivers there */ }); }
    else if (by === 'golem') { why = 'Stamped on by the golem'; killer = g.body('unit', by, 'home', [.62, 1.73, .62], [x - 1.05, 2.35, z + .65] /* its right foot is over him */, 180, (t, a) => { const p = .56 + (t - when.t) * HZ / ACT.stamp; if (p > 0 && p < 1) a[8] = GOLEM_POSE.stamp + p * .999; }); g.wound(-9, killer, 'armL', 'blow', { off: true }); g.wound(-9, killer, 'armR', 'blow', { off: true }); /* with its fists gone it uses its feet */ }
    else if (by !== 'fall') { why = 'Struck'; const r = by === 'troll' ? 0.34 : 0.25, h = by === 'troll' ? 1.4 : by === 'warg' ? 0.32 : 0.6; killer = g.body('unit', by, 'home', [r, h, r], [x, r + h, z + front], 180, (t, a) => { const s = t - when.t, p = 0.55 + s / T; a[2] += (by === 'warg' ? 4.5 : 1.3) * Math.max(0, -s - 0.55 * T - 0.12) + (by === 'warg' && s > 0.95 ? 0.9 * (1 - Math.exp(-2.2 * (s - 0.95))) : 0); if (p > 0 && p < 1) a[8] = (by === 'troll' ? ANIM.sweep : ANIM.strike) + p * 0.999; }); }
    // the outcome hangs on the tick, so shift the moment until it is the one wanted
    const yaw = by === 'rock' && part === 'head' ? (i === 1 ? -1 : 1) * Math.PI / 2 : Math.PI - turned * Math.PI / 180; // a rock takes them the way it rolls
    const w = (t: number) => ({ tick: tickOf(t), part, how, yaw }), k = { kind, type: by as BodyMeta['type'] };
    for (let n = 0; n < 200; n++) { when.t = at + n / HZ; if (want(fateOf(w(when.t), k, why, victim, tickOf(when.t) * 31 + slot), slot)) break; }
    if (by !== 'fall') g.wound(when.t, id, part, how, { by: killer, yaw, pitch: -0.4, last: true });
    if (by === 'fall') { const from: V3 = [x + 9, high + 0.4, z - 9], T = Math.hypot(9, 7.55) / 24 + 0.15; /* shot from behind, off the front of the wall */ g.arrow(when.t - T, from, [x, high + 1.05, z - 1.45], 'home', false, id); g.wound(when.t, id, 'body', 'arrow', { yaw: -0.87, pitch: -0.1, last: true }); }
    else if (by === 'ballista') { g.at(when.t - 0.12, 'fired', killer, [x, 1, z + 6]); g.at(when.t + .2, 'chop', 'bolt', [x, .06, z - 5.1]); }
    else if (turned) { /* he minds another one, or he would have turned round to him in time */ const c = Math.cos(turned * Math.PI / 180), n = Math.sin(turned * Math.PI / 180), k = first + g.extra.length, start = when.t - .5; g.body('unit', 'footman', 'home', [.25, .6, .25], [x + n * 1.05, .87, z + c * 1.05], turned + 180, (t, a) => { const p = (t - start) / 1.2; if (p > 0 && p < 1) a[8] = ANIM.strike + p * .999; }); g.blows.push({ tick: tickOf(start), from: k, to: slot, bash: false, result: 'windup', pos: [x, .9, z] }); }
    else if (kind === 'unit' && by !== 'golem') { const k = first + g.extra.findIndex(e => e.b.id === killer), pos: V3 = [x, 0.9, z + 0.4]; g.blows.push({ tick: tickOf(when.t - 0.55 * T), from: k, to: slot, bash: false, result: 'windup', pos }); g.blows.push({ tick: tickOf(when.t), from: k, to: slot, bash: false, result: 'hit', pos }); }
    g.at(when.t, 'down', id, [x, 0.9, z], 0, killer || undefined); g.events.at(-1)!.inferred = why;
  };
  doom(0, 'footman', 'rock', 'body', 'blow', f => f.flat && f.neck === undefined && Object.keys(f.broken).length > 1);
  doom(1, 'footman', 'rock', 'head', 'blow', f => f.burst);
  doom(2, 'axeman', 'rock', 'head', 'blow', f => f.neck && !f.burst && Object.keys(f.broken).length < 2);
  doom(3, 'bowman', 'log', 'legR', 'blow', f => !f.burst && !f.off && f.flat < 0.66 && f.broken.legL && f.broken.legR);
  doom(4, 'footman', 'fall', 'body', 'spike', (f, slot) => hash(f.tick, slot) < 0.55); // the neck goes as well, see fateAt
  doom(5, 'footman', 'knight', 'body', 'cut', f => f.half);
  doom(6, 'axeman', 'knight', 'head', 'cut', f => f.off);
  doom(7, 'axeman', 'troll', 'armR', 'blow', f => f.off && f.neck && Object.keys(f.broken).length > 1);
  doom(8, 'bowman', 'warg', 'legL', 'cut', f => f.off);
  doom(9, 'footman', 'ballista', 'body', 'bolt', f => f.half);
  // the dwarves, one at a time: &only=10 and on
  doom(10, 'vanguard', 'knight', 'head', 'cut', f => f.off === 'head');
  doom(11, 'demolitionist', 'knight', 'head', 'cut', f => f.off === 'head');
  doom(12, 'vanguard', 'knight', 'armR', 'cut', f => f.off === 'armR');
  doom(13, 'vanguard', 'troll', 'legL', 'blow', f => f.off === 'legL');
  doom(14, 'vanguard', 'warg', 'legL', 'cut', f => f.off === 'legL');
  // and the ways they fall whole: from the front, from behind, from his left and his right, and by a club from the front, the side and behind
  doom(15, 'vanguard', 'knight', 'body', 'cut', (f, slot) => !f.off && !f.half && hash(f.tick * 31 + slot, 41) > .4);
  doom(16, 'demolitionist', 'knight', 'body', 'cut', f => !f.off && !f.half, 180);
  doom(17, 'vanguard', 'knight', 'body', 'cut', f => !f.off && !f.half, -90);
  doom(18, 'demolitionist', 'knight', 'body', 'cut', f => !f.off && !f.half, 90);
  doom(19, 'vanguard', 'troll', 'body', 'blow', f => !f.off);
  doom(20, 'vanguard', 'troll', 'body', 'blow', f => !f.off, -90);
  doom(21, 'demolitionist', 'troll', 'body', 'blow', f => !f.off, 180);
  // pressed flat, and cut through over the belt
  doom(22, 'vanguard', 'rock', 'body', 'blow', f => f.flat);
  doom(23, 'demolitionist', 'golem', 'body', 'blow', () => true);
  doom(24, 'vanguard', 'knight', 'body', 'cut', f => f.half);
  doom(25, 'demolitionist', 'knight', 'body', 'cut', f => f.half, 180);
  doom(26, 'vanguard', 'knight', 'body', 'cut', f => f.half, -90);
  return g;
}
