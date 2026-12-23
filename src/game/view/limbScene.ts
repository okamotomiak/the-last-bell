// Trolls, bears and zombie bears losing a limb or the head, one at a time: &scene=torn&only=
// trollarm, trollleg, trollhead, bearleg (a foreleg), bearhind, bearhead, zombearleg (a hind leg), zombearfore, zombearhead, zombeartwo.
import { ANIM, HZ, tickOf, type BodyMeta } from '../../sim/tune.ts';
import type { Limb } from '../../sim/wounds.ts';
import type { V3 } from '../../sim/model.ts';
import type { Exchange } from '../../sim/tune.ts';
import type { Show } from './gallery.tsx';
import { fateOf } from './gore.ts';

const ease = (u: number) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
type Step = ['walk', number, number] | ['wait', number] | ['blow'];
export function limbScene(g: Show, only: string): Show {
  const kind = only.startsWith('troll') ? 'troll' : only.startsWith('zombear') ? 'zombear' : 'bear', what = only.slice(kind.length), troll = kind === 'troll', dead = what === 'head';
  const dims: V3 = troll ? [.34, 1.4, .34] : [.34, .41, .34], tall = dims[0] + dims[1], side = kind === 'bear' ? 'home' : 'raid', foes = kind === 'bear' ? 'raid' : 'home';
  const lost: Limb[] = dead ? [] : what === 'arm' ? ['armR'] : what === 'leg' && kind !== 'bear' ? ['legL'] : what === 'hind' ? ['legR'] : what === 'two' ? ['legL', 'armL'] : ['armL'];
  const beat = troll ? 103 : kind === 'zombear' ? 62 : 72, slow = lost.includes('armR') ? 1.7 : lost.includes('armL') ? 1.2 : 1, full = troll ? 1.3 : 2, lame = lost.length > 1 ? .55 : troll && lost[0] === 'legL' ? .55 : troll ? 1.2 : 1.15;
  // Where it is and what it does at every tick, the way the battle would have moved it.
  const path: number[][] = []; let z = -3, code = 0, hp = 1; const at: number[] = [], hits: { from: number; tick: number }[] = [];
  const step = () => { path.push([z, code, hp]); }, go = (s: Step) => {
    if (s[0] === 'walk') for (let i = 0; i < s[1] * HZ; i++) { z += s[2] / HZ * ease(i / 14); step(); }
    else if (s[0] === 'wait') for (let i = 0; i < s[1] * HZ; i++) step();
    else { const n = Math.round(beat * slow), from = path.length; hits.push({ from, tick: from + Math.round(n * .55) }); for (let i = 0; i < n; i++) { code = ANIM.strike + i / n * .999; step(); } code = 0; }
  };
  go(['walk', 1.5 + 1.2, full]);
  if (dead) { at.push(path.length); go(['wait', 12]); }
  else {
    at.push(path.length); go(['wait', .5]); go(['walk', 1.4, lame]);
    if (lost.length > 1) at.push(path.length); go(['walk', troll && lost[0] === 'armR' ? 1.4 : 3.6, lame]); go(['wait', .4]); go(['blow']); go(['blow']); go(['wait', 6]);
  }
  const place = (t: number) => path[Math.max(0, Math.min(path.length - 1, Math.round(t * HZ) + 90))], sec = (tick: number) => (tick - 90) / HZ;
  let end = Infinity; const id = g.body('unit', troll ? 'troll' : kind === 'zombear' ? 'zombear' : 'warg', side, dims, [0, tall, 0], 0, (t, a) => {
    const [Z, c, h] = place(t); a[2] = Z; a[8] = c; a[9] = h; const s = t - end; if (s < 0) return;
    // The battle tips the body over as a stiff post: a troll slowly at first, a bear goes down where it is.
    const u = troll ? Math.min(1, Math.max(0, s - .35) ** 2 * .9 + Math.max(0, s - .35) * .12) : Math.min(1, s * s * 2.5), an = 1.5 * u; a[8] = ANIM.down; a[9] = 0; a[3] = -Math.sin(an / 2) * (troll ? 1 : 0); a[5] = troll ? 0 : Math.sin(an / 2); a[6] = Math.cos(an / 2); a[1] -= dims[1] * (1 - Math.cos(an)); if (troll) a[2] -= dims[1] * Math.sin(an);
  }, kind === 'bear' ? { animal: 'bear' } : {});
  const base = g.make().bodies.length - g.extra.length, slot = (who: string) => base + g.extra.findIndex(q => q.b.id === who), say = (from: string, to: string, tick: number, result: Exchange['result'], pos: V3) => { g.blows.push({ tick, from: slot(from), to: slot(to), bash: false, result, pos }); };
  const Z = path[at[0]][0], killer: Pick<BodyMeta, 'kind' | 'type'> = { kind: 'unit', type: foes === 'home' ? 'knight' : 'orc' };
  // Somebody with a big blade stands in the way, and strikes at the moment it reaches him.
  let hit = sec(at[0]); if (dead) for (let n = 0; n < 300; n++) { hit = sec(at[0] + n); if (fateOf({ tick: tickOf(hit), part: 'head', how: 'cut', yaw: Math.PI - .5 }, killer, 'Struck', kind, tickOf(hit) * 31 + slot(id)).off === 'head') break; }
  const reach = troll ? 1.35 : 1.75, by = g.man(killer.type, foes, -.35, Z + reach, 180, (t, a) => { const p = .55 + (t - hit) * HZ / 72; a[8] = p > 0 && p < 1 ? ANIM.strike + p : 0; const off = Math.max(0, t - hit - .7); a[0] -= 3 * ease(off / 2); });
  say(by, id, tickOf(hit) - 40, 'windup', [0, 1.2, Z + .8]); say(by, id, tickOf(hit), 'hit', [0, 1.2, Z + .8]);
  if (dead) { end = hit; g.wound(hit, id, 'head', 'cut', { by, yaw: Math.PI - .5, last: true }); g.at(hit, 'down', id, [0, tall, Z], 1500, by); g.events.at(-1)!.inferred = 'Struck'; return g; }
  lost.forEach((part, i) => { const s = part.endsWith('L') ? 1 : -1, t = sec(at[i]); g.wound(t, id, part, 'blow', { off: true, by, yaw: s * 2.1, pitch: -.2 }); g.at(t, 'hurt', id, [s * .4, part.startsWith('arm') ? 1 : .5, path[at[i]][0]], 1500, by); g.events.at(-1)!.observed = 'torn off'; });
  const Z2 = path[hits[0].from][0] + (troll ? 2.05 : 1.42), foe = g.man(foes === 'home' ? 'guard' : 'footman', foes, 0, Z2, 180, (t, a) => { for (const h of hits) { const s = t - sec(h.tick), u = s > 0 && s < .75 ? Math.sin(Math.PI * Math.sqrt(s / .75)) : 0; if (u) { a[3] = 0; a[4] = Math.cos(.15 * u); a[5] = Math.sin(.15 * u); a[6] = 0; a[2] += .3 * u; } } });
  for (const h of hits) { say(id, foe, h.from, 'windup', [0, .9, Z2 - .4]); say(id, foe, h.tick, 'hit', [0, .9, Z2 - .4]); }
  return g;
}
