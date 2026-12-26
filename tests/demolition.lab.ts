// What a barrel does to whatever it is put on or beside: node --experimental-strip-types --no-warnings tests/demolition.lab.ts <foes, as troll or footman*6 or an engine> [seeds] [tell]
import { stage } from './reinforce.lab.ts';
import { charges } from '../src/sim/fuse.ts';
import { HZ } from '../src/sim/tune.ts';
const ENGINES = ['catapult', 'trebuchet', 'ballista', 'mangonel', 'volley', 'ram', 'tower', 'bastion'];
const [what = 'troll', seeds = '3', tell] = process.argv.slice(2), [kind, n = '1'] = what.split('*'), machine = (ENGINES as readonly string[]).includes(kind);
for (let seed = 1; seed <= +seeds; seed++) {
  const g = stage(null, [['demolitionist', process.env.X ? +process.env.X : (seed - 2) * .7, -4]], { seed } as never), u = g.of('demolitionist')[0];
  const e = machine ? g.s.engines.bring(kind as 'ram', 0, 7, false) : null, foes = machine ? [] : Array.from({ length: +n }, (_, i) => g.us.recruit(kind as 'troll', (i % 3 - 1) * .9, 8 + Math.floor(i / 3) * .9)), id = e?.id ?? foes[Math.floor(foes.length / 2)].id, full = foes.reduce((s, o) => s + o.maxHp, 0);
  g.step(6); g.s.command({ type: 'blast', ids: [u.id], id }); let was = ''; const from = g.s.tick;
  const done = g.step(40 * HZ, () => { const w = `${u.mem.step ?? '-'} ${u.state} ${u.reason} hp ${u.hp}`; if (tell && w !== was) { was = w; console.log(((g.s.tick - from) / HZ).toFixed(2), w, [u.x, g.us.feet(u), u.z].map(k => k.toFixed(1)).join(' '), charges(g.us).map(c => c.at.map(k => k.toFixed(1)).join(' ')).join('|'), foes[0] ? `foe ${foes[0].x.toFixed(1)} ${foes[0].z.toFixed(1)} ${foes[0].state} ${foes[0].reason}` : ''); } return g.log.some(k => k.type === 'blast'); }), at = g.log.find(k => k.type === 'blast');
  const away = at ? Math.hypot(u.x - at.pos[0], u.z - at.pos[2]) : 0; g.step(HZ * 3);
  console.log(what, `seed ${seed}`, done ? `blew up after ${((at!.tick - from) / HZ).toFixed(1)} s, he was ${away.toFixed(1)} m away, hp ${u.hp}` : 'NEVER', e ? `engine ${e.alive ? `${(e.hp / e.maxHp * 100).toFixed(0)}% left, lost ${e.b.lost}` : 'wrecked'}` : `down ${foes.filter(o => o.hp <= 0).length}/${foes.length}, harm ${(full - foes.reduce((s, o) => s + Math.max(0, o.hp), 0)).toFixed(1)} of ${full}, wounds ${foes.flatMap(o => o.wounds.filter(w => w.off).map(w => w.part)).join(' ')}`, g.log.filter(k => k.type === 'boot' || / the barrel back/.test(k.observed)).map(k => k.observed).join('; '), g.log.filter(k => /Swatted/.test(k.inferred ?? '')).length ? 'swatted' : '');
  g.free();
}
process.exit();
