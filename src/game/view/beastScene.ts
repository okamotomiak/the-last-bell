// One beast, or one of the Infernal Host, by itself, for filming: see ?gallery&scene=beasts, zombear and infernal. Made up by hand, like the rest of the gallery.
import { Show, tip, type Anim } from './show.ts';
import { HZ, tickOf } from './types.ts';
import type { Scenario, V3 } from '../../sim/model.ts';
import { ANIM, type Exchange } from '../../sim/tune.ts';
import { bodyShape, type InfernalKind } from '../../sim/roster.ts';
import { HANG, HEAVE, pull, type Climb } from '../../sim/zombear.ts';

/** A dog or a bear by itself, for filming: &only=dogwalk|dogtrot|dogrun|doggaits|dogidle|dogbite|doghurt|dogdeath and the same for the bear, with bearcharge and bearswipe. */
export function wild(o: Partial<Scenario>, only: string) {
  const g = new Show(o), k = only.startsWith('bear') ? 'bear' as const : 'dog' as const, bear = k === 'bear', does = only.slice(k.length), dims: V3 = bear ? [.34, .41, .34] : [.25, .25, .25];
  const beast = (x: number, z: number, yaw: number, f?: Anim) => g.body('unit', 'warg', 'home', dims, [x, dims[0] + dims[1], z], yaw, f, { animal: k });
  const bump = (t: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
  /** Metres gone by time t at a changing speed. */
  const gone = (v: (t: number) => number) => { const d = [0]; for (let i = 0; i < 1500; i++) d.push(d[i] + v(i / 100 - 1.5) / 100); return (t: number) => { const u = Math.max(0, (t + 1.5) * 100), i = Math.min(1499, Math.floor(u)); return d[i] + (d[i + 1] - d[i]) * (u - i); }; };
  const along = (v: (t: number) => number, from: number) => { const d = gone(v); return beast(from, 2, 90, (t, a) => { a[0] += d(t); }); };
  if (does === 'walk' || does === 'hurt') { const id = along(() => bear ? 1.15 : 1.05, -7); if (does === 'hurt') g.wound(.2, id, 'armL', 'arrow'); }
  else if (does === 'trot') along(() => 2.4, -12);
  else if (does === 'run') along(() => bear ? 2.7 : 4.85, bear ? -15 : -24);
  else if (does === 'gaits') along(t => bear ? 1.2 * bump(t, 0, .7) + 1.5 * bump(t, 4, 5) - 2.7 * bump(t, 8, 8.8) : 1.1 * bump(t, 0, .5) + 1.4 * bump(t, 3, 3.6) + 2.35 * bump(t, 5.5, 6.3) - 4.85 * bump(t, 8.5, 9.2), -12);
  else if (does === 'bite' || does === 'charge' || does === 'swipe') {
    const every = (does === 'bite' ? 43 : does === 'charge' ? 44 : 72) / HZ, gap = does === 'bite' ? .98 : 1.42, v = bear ? 2.7 : 4.8, first = 2, contact = (n: number) => first + every * (.55 + n), blows = does === 'bite' ? 4 : does === 'swipe' ? 2 : 1, end = contact(blows - 1), charge = does === 'charge';
    const from = first - (charge ? 0 : .1), foe = 1, id = beast(foe - gap, 2, 90, (t, a) => { const d = Math.max(0, from - t), brake = .35; a[0] -= does === 'swipe' ? 1.2 * d : v * (d < brake ? d * d / (2 * brake) : d - brake / 2); const u = (t - first) / every; if (u > 0 && u < blows - .001 && (!charge || u < .56)) a[8] = ANIM.strike + (u % 1) * .999; });
    const prey = g.man('footman', 'raid', foe, 2, -90, (t, a) => { const s = Math.max(0, t - end), u = Math.min(1, s * s * (bear ? 5 : 2.6) + s * .8); if (s > 0) { tip(a, [1, 0, 0], -1.5 * u); a[1] -= .6 * u; a[0] += (bear ? charge ? .1 : .9 : .15) * (1 - Math.exp(-3 * s)); a[8] = 9; if (!charge || t > end + 114 / HZ) a[9] = 0; } });
    const slots = g.extra.map((_, i) => g.make().bodies.length - g.extra.length + i), blow = (t: number, result: Exchange['result'], more: Partial<Exchange> = {}) => g.blows.push({ tick: tickOf(t), from: slots[0], to: slots[1], bash: false, result, pos: [foe, .8, 2], ...more });
    for (let n = 0; n < blows; n++) { blow(first + every * n, 'windup', charge ? { bear: 'rush' } : {}); blow(contact(n), 'hit', charge ? { bear: 'rush', start: tickOf(end) } : {}); }
    if (charge) { for (const at of [72, 114]) blow(end + at / HZ, 'hit', { bear: 'maul', start: tickOf(end) }); blow(end + 126 / HZ, 'grapple', { bear: 'release', start: tickOf(end) }); }
    const fell = charge ? end + 114 / HZ : end; g.wound(fell, prey, does === 'bite' ? 'legL' : 'body', 'cut', { by: id, last: true }); g.at(fell, 'down', prey, [foe, .9, 2], 0, id);
  } else if (does === 'death') { const id = beast(0, 2, 90, (t, a) => { a[0] += Math.min(0, (t - 1.2)) * (bear ? 1.2 : 1.1); if (t > 1.2) { a[8] = 9; a[9] = 0; } }); g.wound(1.2, id, 'body', 'arrow', { last: true }); g.at(1.2, 'down', id, [0, .5, 2]); }
  else beast(0, 2, 60);
  return g;
}
/** One zombie bear. only=stand, walk, approach, attack, climb, hunt (over the wall, along the top and down after somebody) or death (one in the run, one on a wall). */
export function zombears(o: Partial<Scenario>, only: string) {
  const g = new Show(o), feet = .77, face = .45, rows = 6;
  const wall = (x0: number, n: number, z = 0) => { const k = g.pieces.length; for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) g.put('stone', x0 + i * .91, z, 0, { y: .25 + j * .502 }); g.tie('mortar', g.pieces.slice(k).map(p => p.id)); };
  /** Puts down where it is at every tick, one stretch after another, the way the battle would move it. */
  const bear = (x: number, z: number, yaw: number) => {
    const path: number[][] = []; let y = 0, hp = 1; const id = g.body('unit', 'zombear', 'raid', [.34, .41, .34], [0, 0, 0], 0, (t, a) => { const q = path[Math.max(0, Math.min(path.length - 1, Math.round(t * HZ) + 90))]; a[0] = q[0]; a[1] = q[1] + feet - .41 * (1 - Math.cos(q[6])); a[2] = q[2]; a[3] = a[5] = 0; a[4] = Math.sin(q[3] / 2); a[6] = Math.cos(q[3] / 2); if (q[6]) tip(a, [1, 0, 0], q[6]); a[8] = q[4]; a[9] = q[5]; });
    const step = (code = 0, over = 0) => { path.push([x, y, z, yaw, code, hp, over]); };
    const b = {
      id, now: () => (path.length - 90) / HZ, at: () => [x, y + .7, z] as V3,
      wait(ticks: number) { while (ticks-- > 0) step(); return b; },
      run(X: number, Z: number, v = 2.35) { const to = Math.atan2(X - x, Z - z); for (;;) { const d = Math.hypot(X - x, Z - z), s = v / HZ; if (d < s) return b; x += (X - x) / d * s; z += (Z - z) / d * s; yaw += Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)) * .12; step(); } },
      blow(foe: string, last = false) {
        const from = path.length, slot = (who: string) => g.extra.findIndex(q => q.b.id === who), put = (tick: number, result: Exchange['result']) => { g.blows.push({ tick, from: slot(id), to: slot(foe), bash: false, result, pos: [x + Math.sin(yaw), .8, z + Math.cos(yaw)] }); };
        put(from, 'windup'); for (let i = 0; i < 62; i++) step(i < 34 || !last ? ANIM.strike + i / 62 : 0); const at = from + 34; put(at, 'hit'); g.wounds.push({ tick: at, id: foe, part: last ? 'body' : 'armL', how: 'cut', by: id, yaw /* they all stand facing it at yaw 0 */, pitch: 0, last: last || undefined }); if (last) g.events.push({ tick: at, type: 'down', id: foe, other: id, contacts: [], observed: 'down', pos: [x + Math.sin(yaw), .9, z + Math.cos(yaw)], power: 1500 }); return b;
      },
      climb(claws: Climb, stop = Infinity) {
        g.events.push({ tick: path.length, type: 'climb', id, contacts: [], observed: 'climb', pos: [x, y, z], claws }); const { via, legs } = claws; let gone = 0;
        for (let k = 0; k < legs.length; k++) { const a = via[k], e = via[k + 1], long = Math.hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]); let d = 0; while (d < long && gone < stop) { const s = pull(legs[k], d, long - d, 9.81) / HZ; d += s; gone += s; const u = Math.min(1, d / long); x = a[0] + (e[0] - a[0]) * u; y = a[1] + (e[1] - a[1]) * u; z = a[2] + (e[2] - a[2]) * u; yaw += Math.atan2(Math.sin(claws.yaw - yaw), Math.cos(claws.yaw - yaw)) * .2; step(ANIM.climb + .5); } }
        return b;
      },
      die(drop = false) {
        hp = 0; const at = path.length; g.wounds.push({ tick: at, id, part: 'body', how: 'bolt', by: '', yaw: 0, pitch: -.2, last: true }); g.events.push({ tick: at, type: 'down', id, contacts: [], observed: 'down', pos: b.at(), power: 1500 });
        let v = 0, over = 0, go = drop ? .5 : 1.6; for (let i = 0; i < 600; i++) { if (y > 0) { v -= 9.81 / HZ; y = Math.max(0, y + v / HZ); over = Math.min(1.2, over + .02); z += .9 / HZ; } else { z += (drop ? 1 : -1) * go / HZ; go *= .93; over += (1.5 - over) * .06; } step(9, drop ? -over : 0); } return b;
      },
    }; return b;
  };
  const top = rows * .502, over = (x: number, from: number, down = true): Climb => ({ via: [[x, 0, from], [x, 0, face + HANG], [x, top, face + HANG], [x, top, .25], ...(down ? [[x, top, -.25], [x, top, -face - HANG], [x, 0, -face - HANG], [x, 0, -1.2]] as V3[] : [])], legs: down ? ['to', 'up', 'over', 'top', 'off', 'down', 'away'] : ['to', 'up', 'over'], yaw: Math.PI });
  const fall = (from: () => number, z0: number, dir: number): Anim => (t, a) => { const s = Math.max(0, t - from()), u = Math.min(1, s * s * 5 + s * .8); a[2] = z0 + dir * .9 * (1 - Math.exp(-3 * s)); if (s > 0) { tip(a, [1, 0, 0], 1.5 * u * dir); a[1] -= .6 * u; a[8] = 9; a[9] = 0; } };
  if (only === 'attack') {
    // he holds his mark until the last one: how a blow drives him back and how he steps up again is drawn, see driven() in mauled.ts
    let end = 0; const b = bear(0, 6, Math.PI), foe = g.man('guard', 'home', 0, 0, 0, fall(() => end, 0, -1));
    b.run(0, 2.2).run(0, 1.7, 1.5); for (let i = 0; i < 4; i++) { b.blow(foe, i === 3); if (i < 3) b.wait(20); } end = b.now() - 28 / HZ; b.wait(300);
  } else if (only === 'climb') {
    wall(-2.7, 7); const b = bear(0, 6, Math.PI); b.run(0, 1.1).climb(over(0, 1.1)).run(0, -7).wait(200);
  } else if (only === 'hunt') {
    let end = 0; wall(-4.5, 10); const b = bear(-3, 5, Math.PI), foe = g.man('mason', 'home', 3.4, -4.4, 0, fall(() => end, -4.4, -1)); b.run(-3, 1.1).climb(over(-3, 1.1, false)); b.run(1.6, .1, 1.46);
    b.climb({ via: [[1.6, top, .1], [1.6, top, -face - HANG], [1.6, 0, -face - HANG], [1.6, 0, -1.2]], legs: ['off', 'down', 'away'], yaw: Math.PI }).run(2.8, -3.1).blow(foe, true); end = b.now() - 28 / HZ; b.wait(300);
  } else if (only === 'death') {
    bear(-3, 9, Math.PI).run(-3, .6).die(); wall(1, 5); bear(2.8, 8, Math.PI).run(2.8, 1.1).climb(over(2.8, 1.1), HEAVE * 3.6).die(true);
  } else if (only === 'stand') bear(0, 0, Math.PI).wait(600);
  else if (only === 'walk') bear(-6, 1, Math.PI / 2).run(6, 1, 1.2).wait(200);
  else bear(-4, 11, Math.PI).run(-4, 5).run(1.5, 1).wait(300);
  const first = g.make().bodies.length - g.extra.length; for (const e of g.blows) { e.from += first; e.to += first; }
  return g;
}
/** One of the Host doing one thing from t=1 on, facing +Z: move=idle|walk|hit|fall|rise|death or the name of an act in ANIM (strike, throw, wall ...). v= is m/s for walk, the seconds of an act otherwise. */
export function infernalMove(g: Show, kind: InfernalKind, move: string, v: number) {
  const { r, hh } = bodyShape(kind), up = r + hh, code = ANIM[move as keyof typeof ANIM] as number | undefined, T = v || 1.6, ease = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
  const id = g.body('unit', kind, 'raid', [r, hh, r], [0, up, move === 'walk' ? -4 : 0], 0, (t, a) => {
    const lie = move === 'fall' || move === 'death' ? ease((t - 1) / .6) : move === 'rise' ? 1 - ease((t - 1) / .7) : 0;
    if (move === 'walk') a[2] += Math.max(0, t) * (v || 1.4);
    else if (code !== undefined && move !== 'move' && t >= 1) a[8] = code + ((t - 1) / T % 1) * .999;
    if (move === 'death' && t >= 1) a[8] = ANIM.down;
    if (lie) { tip(a, [1, 0, 0], lie * Math.PI / 2); a[1] = r + hh * Math.cos(lie * Math.PI / 2); a[2] += hh * Math.sin(lie * Math.PI / 2); }
  });
  const at = (t: number, state: 'fallen' | 'recovering' | 'down' | 'seek') => g.notes.push({ tick: tickOf(t), id, state, reason: '', route: null }), p: V3 = [0, up, 0];
  if (move === 'fall') { at(1, 'fallen'); g.at(1, 'fall', id, p); }
  if (move === 'rise') { at(0, 'fallen'); g.at(0, 'fall', id, p); at(1, 'recovering'); at(1.7, 'seek'); g.at(1.7, 'recover', id, p); }
  if (move === 'death') { at(1, 'down'); g.at(1, 'down', id, p); }
  if (move === 'hit') g.at(1, 'hurt', id, p);
  return g;
}
