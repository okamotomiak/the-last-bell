// The ways to die that ?gallery&scene=gore shows. Kept apart from the page so that tests can stand on it.
import { ACT, GOLEM_POSE } from '../../sim/golem.ts';
import type { V3 } from '../../sim/model.ts';
import { hash } from '../../sim/math.ts';
import { ANIM } from '../../sim/tune.ts';
import type { Harm, Wound } from '../../sim/wounds.ts';
import { reeled, shoved, swept } from './deaths.ts';
import { fateOf, type Fate } from './gore.ts';
import { tip, type Show } from './show.ts';
import { HZ, tickOf, type BodyMeta } from './types.ts';
import { topple } from './wallFall.ts';

const HELD_BY = .1, /** he turns to the club as it comes, so that it takes him in the belly and he can fold over it */ TURNS = 1.1, CLUBBED = { tick: 0, flung: true } as Fate;
/** One way to die per spot, two rows of five from x = -6, a second and a half in. Needs &gore. &only=0..9 stages one alone, and 10..26 one on a dwarf. */
export function goreScene(g: Show, only: string | null) {
  const at = 1.5; for (let i = 0; i < 5; i++) g.put('block', 6, -1.6); const first = g.make().bodies.length; // a wall to be shot off
  const doom = (i: number, victim: BodyMeta['type'], by: 'rock' | 'log' | 'fall' | 'knight' | 'troll' | 'warg' | 'ballista' | 'golem', part: Wound['part'], how: Harm, want: (f: Fate, slot: number) => unknown, /** degrees he is turned away from whoever strikes him */ turned = 0) => {
    if (only ? +only !== i : i > 9) return;
    const x = -6 + (i % 5) * 3, z = i < 5 ? 0 : 6, when = { t: at }, high = by === 'fall' ? 3.5 : 0, slot = first + g.extra.length;
    const stout = i > 9; // dwarfs are thrown in a way of their own
    const front = by === 'warg' ? 1.3 : by === 'troll' ? stout ? 1.75 : 2.4 /* far enough that the head of the club lands on him, not the haft */ : 1.08, T = by === 'warg' ? 49 / HZ : by === 'troll' ? 103 / HZ : 72 / HZ;
    const id = g.man(victim, 'raid', x, z, turned, (t, a) => {
      if (stout) {
        const s = Math.max(0, t - when.t), u = Math.min(1, by === 'log' ? s * s * 3 + s * 0.8 : by === 'rock' && part === 'body' ? s * s * 9 + s : by === 'warg' ? 0.05 * s + 0.62 * s ** 3 : s * s * 3.4 + s * 0.9); const over = high ? topple(s) : undefined, lean = over ? -over[0] : (by === 'log' ? 1.5 : -1.5) * u; tip(a, i === 1 ? [-0.5, 0, -0.87] : i === 2 ? [-0.6, 0, 0.8] : i === 4 ? [-0.9, 0, -0.44] : [1, 0, 0], lean); const lower = 0.6 * (1 - Math.cos(lean)); a[1] -= lower; if (by === 'log') a[2] -= 0.95 * (1 - Math.exp(-2.6 * s)); if (over) { a[1] = over[1]; a[2] += over[2]; }
        if (by === 'troll') { const f = Math.min(s, 0.97), slide = 0.5 * (1 - Math.exp(-4 * Math.max(0, s - 0.97))); a[2] -= 4.2 * f + slide; a[1] += Math.max(0, 4.5 * f - 4.9 * f * f) + 0.25 * Math.sin(Math.PI * Math.min(1, s)); } // clubs send people flying in a real siege
        if (s > 0) { a[8] = 9; a[9] = 0; }
        return;
      }
      if (by === 'troll') { const step = (v: number) => (q => q * q * (3 - 2 * q))(Math.min(1, Math.max(0, v))); tip(a, [0, 1, 0], TURNS * step((t - when.t + .26) / .26) * (1 - step((t - when.t - HELD_BY) / .5))); }
      const s = Math.max(0, t - when.t), u = Math.min(1, by === 'log' ? s * s * 7 + s * 2.6 : by === 'rock' && part === 'body' ? s * s * 9 + s : by === 'warg' ? 0.05 * s + 0.62 * s ** 3 : by === 'troll' ? (q => q * q * (3 - 2 * q))(Math.min(1, Math.max(0, s - HELD_BY) / .5)) /* no sooner than it lets go of him, and over on his back as he flies */ : s * s * 3.4 + s * 0.9); const q = s * 1.3, over = high ? topple(q) : undefined, lean = over ? -over[0] : (by === 'log' ? 1.5 : -1.5) * u; if (i !== 2) { tip(a, i === 1 ? [-0.5, 0, -0.87] : i === 4 ? [-0.9, 0, -0.44] : [1, 0, 0], lean); a[1] -= 0.6 * (1 - Math.cos(lean)); } if (by === 'log') a[2] -= 0.95 * (1 - Math.exp(-2.6 * s)); if (over) { a[1] = over[1]; a[2] += over[2] + 0.5 * Math.min(0.7, Math.max(0, q - 0.4)); /* out from the edge and well clear of the blocks, not slid down their face */ }
      if (i === 2) { /* thrown the way the rock went and turned with it, two steps to stay on his feet until the neck gives, and only then down */ const step = (from: number, to: number) => { const v = Math.min(1, Math.max(0, (s - from) / (to - from))); return v * v * (3 - 2 * v); }, q = Math.max(0, s - .82); a[0] -= reeled(s); tip(a, [0, 1, 0], -.75 * step(.01, .3)); tip(a, [0, 0, 1], .1 * Math.sin(Math.PI * Math.min(1, s / .4))); const l = -1.5 * Math.min(1, q * q * 7 + q * .3) /* knees first, then over on his side and back, face up */; tip(a, [0.77, 0, -0.64], l); a[0] += .41 * Math.sin(l); a[2] += .49 * Math.sin(l); a[1] -= 0.66 * (1 - Math.cos(l)); /* about his boots: they stay where they stood */ }
      if (by === 'troll') { /* for a tenth of a second he goes with the head of the club, folded round it; then it lets go of him and he is sent flat and fast, rolling right over once in the air, down within half a second, and skids */ const on = Math.min(1, s / HELD_BY), f = Math.min(Math.max(0, s - HELD_BY), 0.56), roll = f / 0.56, by = Math.max(0, s - HELD_BY - 0.56); tip(a, [0, 0, 1], -2 * Math.PI * roll * roll * (3 - 2 * roll)); a[0] -= 1.05 * on + 3.6 * f + .5 * (1 - Math.exp(-4.5 * by)) - swept(CLUBBED, s * HZ); a[2] -= .35 * on + 5.8 * f + (1 - Math.exp(-4.5 * by)) - shoved(CLUBBED, s * HZ) /* the view has its own push for those a club lands on */; a[1] += Math.max(0, 5 * f - 9 * f * f); }
      if (i === 6 && t > when.t - 1.1 && s === 0) a[8] = ANIM.strike + .34 * Math.min(1, (t - when.t + 1.1) / .7); // he has his axe up for a blow of his own, and is too late with it
      if (s > 0) a[8] = 9; if (s > .1) a[9] = 0; // hurt before the wound is told of, they would wear a bandage for a tick
    }, high);
    let killer = '', kind: BodyMeta['kind'] = 'unit', why = '';
    // off the head it glances aside; off a body it settles, then rolls away
    if (by === 'rock') { kind = 'boulder'; why = 'Struck by a rock'; const head = part === 'head'; killer = g.body(kind, undefined, 'home', [0.36, 0.36, 0.36], [x, 12, z], 0, (t, a) => { const s = t - when.t, m = Math.max(0, s), roll = head ? (i === 1 ? 1.7 : 1.55) * (1 - Math.exp(-6 * m)) : 0 /* it lies on him and stays: rolling off later, nothing would be seen to push it */;
      a[1] = i === 2 && s < 0 ? 1.76 - 3.6 * s : s < 0 ? 2.11 - 9 * s : head ? Math.max(0.36, 2.11 - 6 * m - 4.9 * m * m) : Math.max(0.36, roll > 0 && roll < 0.8 ? 0.36 + 0.12 * Math.sqrt(1 - (roll / 0.8) ** 2) : 0, 2.11 - 6.6 * m - 15 * m * m /* he folds up under it: down in a fifth of a second */, 0.36 + 0.1 * Math.sin(Math.PI * Math.min(1, Math.max(0, (m - 0.185) / 0.14))) /* and comes up off him once */); /* off a head away from the shield arm if there is one, off a chest over the arm it broke, clear of the face */ const way = i === 1 || i === 2 || !head ? -1 : 1; if (i === 2) { /* flat and fast against the side of his head. It stops at the skin and springs back off it the way it came, down on the grass clear of him while he still reels, one low hop and a short roll */ a[2] += .1; if (s < 0) a[0] -= 7 * s - .45 /* it stops at the skin of his head, it does not go into it */; else { const off = Math.max(0, m - .02), T = .29, past = Math.max(0, off - T), hop = Math.min(1, past / .24), run = 2.5 * Math.min(off, T) + .6 * (1 - Math.exp(-3.4 * past)); a[1] = off < T ? Math.max(.36, 1.76 - 3.4 * off - 4.9 * off * off) : .36 + .14 * Math.sin(Math.PI * hop); a[0] += .45 + run; tip(a, [0, 0, 1], -run / .36); } } else a[0] += way * roll; if (!head) a[2] -= 0.15 * Math.min(1, m * 4); if (i !== 2) tip(a, [0, 0, way], -roll / 0.36); }); }
    else if (by === 'log') { kind = 'log'; why = 'Crushed by a rolling log'; killer = g.body(kind, 'post', 'home', [0.2, 1.1, 0.2], [x, 0.2, z + 0.2], 0, (t, a) => { const s = t - when.t, d = s < 0 ? s * 8 : 2.3 * (1 - Math.exp(-3.4 * s)) - .14 * (1 - Math.exp(-30 * s)) * Math.exp(-7 * s); /* checked for a moment by the shins it takes away */ a[2] -= d; tip(a, [0, 0, 1], Math.PI / 2); tip(a, [1, 0, 0], -d / 0.2); }); }
    else if (by === 'ballista') { kind = 'engine'; why = 'Hit by a bolt'; killer = g.engine('ballista', 'home', x, z + 6, 180, (t, a) => { a[8] = t < when.t - 0.12 ? 1 : 0; }); g.body('bolt', undefined, 'home', [0.05, 1.3, 0.05], [x, 1.05, z], 0, (t, a) => { const s = t - when.t, on = Math.min(1, Math.max(0, s / .2)), q = Math.max(0, s - .2); a[2] -= Math.max(-5, Math.min(.2, s) * 30 - 1.45); /* its point is at the chest as it kills, not its middle */ a[1] -= .8 * on; tip(a, [1, 0, 0], -Math.PI / 2 - .42 * on * on + .13 * Math.exp(-3.2 * q) * Math.sin(48 * q)); /* it ends up in the ground behind him and shivers there */ }); }
    else if (by === 'golem') { why = 'Stamped on by the golem'; killer = g.body('unit', by, 'home', [.62, 1.73, .62], [x - 1.05, 2.35, z + .65] /* its right foot is over him */, 180, (t, a) => { const p = .56 + (t - when.t) * HZ / ACT.stamp; if (p > 0 && p < 1) a[8] = GOLEM_POSE.stamp + p * .999; }); g.wound(-9, killer, 'armL', 'blow', { off: true }); g.wound(-9, killer, 'armR', 'blow', { off: true }); /* with its fists gone it uses its feet */ }
    else if (by !== 'fall') { why = 'Struck'; const r = by === 'troll' ? 0.34 : 0.25, h = by === 'troll' ? 1.4 : by === 'warg' ? 0.32 : 0.6; killer = g.body('unit', by, 'home', [r, h, r], [x - (by === 'troll' && !stout ? .75 : 0) /* so that the club comes at him from the side and the front */, r + h, z + front], 180, (t, a) => { const s = t - when.t, p = by !== 'troll' || stout ? 0.55 + s / T : s < -0.24 ? 0.3 * Math.min(1, (s + 0.95) / 0.5) : s < 0 ? 0.3 + 0.216 * ((s + 0.24) / 0.24) ** 2 /* round through a quarter of a second, so that the arc is seen, gathering speed and not at him before the blow counts */ : s < 0.1 ? 0.516 + s * 0.17 /* where it lands: from there it has his weight on it */ : s < 0.18 ? 0.533 + (s - 0.1) * 0.5 /* he leaves it */ : s < 0.313 ? 0.573 + (s - 0.18) * 2.6 /* then right through and out of the way */ : 0.92 + (s - 0.313) * 0.2; if (i === 5) a[2] += .3 * (1 - Math.exp(-4 * Math.max(0, s - .16))); /* a step back from what falls at his feet */ a[2] += (by === 'warg' ? 4.5 : 1.3) * Math.max(0, -s - 0.55 * T - 0.12) + (by === 'warg' && s > 0.95 ? 0.9 * (1 - Math.exp(-2.2 * (s - 0.95))) : 0); if (p > 0 && p < 1) a[8] = (by === 'troll' ? ANIM.sweep : ANIM.strike) + p * 0.999; }); }
    // the outcome hangs on the tick, so shift the moment until it is the one wanted
    const yaw = by === 'rock' && part === 'head' ? (i === 1 || i === 2 /* from his other side: on the sword side the axe over his shoulder takes the rock */ ? -1 : 1) * Math.PI / 2 : by === 'troll' && !stout ? Math.PI - TURNS : Math.PI - turned * Math.PI / 180; // a rock takes them the way it rolls
    const w = (t: number) => ({ tick: tickOf(t), part, how, yaw }), k = { kind, type: by as BodyMeta['type'] };
    for (let n = 0; n < 200; n++) { when.t = at + n / HZ; if (want(fateOf(w(when.t), k, why, victim, tickOf(when.t) * 31 + slot), slot)) break; }
    if (by !== 'fall') g.wound(when.t, id, part, how, { by: killer, yaw, pitch: -0.4, last: true });
    if (by === 'fall') { const from: V3 = [x + 4, high + 0.9, z - 12], T = Math.hypot(4, 10.4) / 24 + 0.15; /* shot in the back: it drives him the way he falls, off the front of the wall */ g.arrow(when.t - T, from, [x, high + 1.2, z - 1.55], 'home', false, id); g.wound(when.t, id, 'body', 'arrow', { yaw: -0.35, pitch: -0.1, last: true }); }
    else if (by === 'ballista') { g.at(when.t - 0.12, 'fired', killer, [x, 1, z + 6]); g.at(when.t + .2, 'chop', 'bolt', [x, .06, z - 5.1]); }
    else if (turned) { /* he minds another one, or he would have turned round to him in time */ const c = Math.cos(turned * Math.PI / 180), n = Math.sin(turned * Math.PI / 180), k = first + g.extra.length, start = when.t - .5; g.body('unit', 'footman', 'home', [.25, .6, .25], [x + n * 1.05, .87, z + c * 1.05], turned + 180, (t, a) => { const p = (t - start) / 1.2; if (p > 0 && p < 1) a[8] = ANIM.strike + p * .999; }); g.blows.push({ tick: tickOf(start), from: k, to: slot, bash: false, result: 'windup', pos: [x, .9, z] }); }
    else if (kind === 'unit' && by !== 'golem') { const k = first + g.extra.findIndex(e => e.b.id === killer), pos: V3 = [x, 0.9, z + 0.4]; if (i === 6) g.blows.push({ tick: tickOf(when.t) - 67, from: slot, to: k, bash: false, result: 'windup', pos }); /* without a blow of his own he would only be on guard once the other one's comes, and jump there. The tick picks the kind of blow: this one has him winding up in one go */ g.blows.push({ tick: tickOf(when.t - 0.55 * T), from: k, to: slot, bash: false, result: 'windup', pos }); g.blows.push({ tick: tickOf(when.t), from: k, to: slot, bash: false, result: 'hit', pos }); }
    g.at(when.t, 'down', id, [x, 0.9, z], 0, killer || undefined); g.events.at(-1)!.inferred = why;
  };
  doom(0, 'footman', 'rock', 'body', 'blow', f => f.flat && f.neck === undefined && Object.keys(f.broken).length > 1);
  doom(1, 'footman', 'rock', 'head', 'blow', f => f.burst);
  doom(2, 'axeman', 'rock', 'head', 'blow', f => f.neck && !f.burst && Object.keys(f.broken).length < 2);
  doom(3, 'bowman', 'log', 'legR', 'blow', f => !f.burst && !f.off && f.flat < 0.66 && f.broken.legL && f.broken.legR);
  doom(4, 'footman', 'fall', 'body', 'spike', (f, slot) => hash(f.tick, slot) < 0.55); // the neck goes as well, see fateAt
  doom(5, 'footman', 'knight', 'body', 'cut', f => f.half);
  doom(6, 'axeman', 'knight', 'head', 'cut', f => f.off);
  doom(7, 'axeman', 'troll', 'armL', 'blow', f => f.off && f.neck && Object.keys(f.broken).length > 1);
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
