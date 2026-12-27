// What dwarven vanguards do to the big ones, next to the same money in guards, knights or griffin knights: node --experimental-strip-types --no-warnings tests/vanguard.lab.ts <arm> [foes, as troll+footman*6] [seeds]
import { run } from './lab.ts';
import { D } from './designs.ts';
import { SCENARIOS } from './yards.ts';
import { KINDS, UNIT_SPEC, type Blueprint, type Scenario } from '../src/sim/model.ts';
const [arm = 'vanguard*2', foes = 'golem', seeds = '4', tell] = process.argv.slice(2), wall = [-1, 1].flatMap(s => Array.from({ length: 5 }, (_, i) => [0, 1].map(k => ['stone', s * (2.2 + i * 1.1), 0, k] as const)).flat());
const list = (s: string) => s.split('+').map(w => { const [k, n = '1'] = w.split('*'); return [k, +n] as const; });
const units = list(arm).flatMap(([kind, n], j) => Array.from({ length: n }, (_, i) => ({ id: `${kind}-${i + 1}`, kind, x: (i - (n - 1) / 2) * 1.6, y: 0, z: -2.4 - j * 1.8, yaw: 0 }))), price = units.reduce((s, u) => s + UNIT_SPEC[u.kind as 'guard'].cost, 0);
const base = D('sandbox', wall.map(w => [w[0], w[1], w[2]]) as never), out: string[] = []; let won = 0, harm = 0, lives = 0, secs = 0;
for (let seed = 1; seed <= +seeds; seed++) {
  const s = { ...SCENARIOS.sandbox, seed, impacts: [], duration: 90, yard: { ...SCENARIOS.sandbox.yard, z0: -16, z1: 30 }, entry: { x0: -2, x1: 2, z0: 14, z1: 18 }, allowed: KINDS, groups: list(foes).map(([type, count]) => ({ type, count, t: 0 })) } as unknown as Scenario;
  const seen = new Map<string, string>(), r = run({ ...base, seed, units } as unknown as Blueprint, s, { seed } as never, tell ? sim => { for (const u of sim.units.list) if (u.type === 'vanguard') { const w = `${u.mem.step ?? '-'} ${u.state} ${u.reason}`; if (seen.get(u.id) !== w) { seen.set(u.id, w); console.log((sim.tick / 60).toFixed(2), u.id, u.hp.toFixed(1), w, [u.x, u.y, u.z].map(n => n.toFixed(1)).join(' ')); } } } : undefined, 90);
  const L = r.sim.units.list, all = L.filter(u => u.side === 'raid'), left = all.filter(u => u.hp > 0 && !u.b.gone && u.state !== 'retreat').length, men = L.filter(u => u.side === 'home' && u.hp > 0).length, slams = r.events.filter(e => e.type === 'slam' && /^vanguard/.test(e.id)).length, swat = r.events.filter(e => /Swatted out/.test(e.inferred ?? '')).length, off = r.events.filter(e => e.type === 'part').length;
  const n = (how: RegExp, type: string) => r.events.filter(e => e.type === type && how.test(e.inferred ?? 'x')).length;
  won += +!left; lives += men; secs += r.sim.tick / 60; harm += all.reduce((s, u) => s + Math.max(0, u.maxHp - Math.max(0, u.hp)), 0); out.push(`${men}v${left} ${(r.sim.tick / 60) | 0}s blows ${slams} swatted ${swat / 2 | 0} limbs ${off} rides ${n(/./, 'latch')} thrown ${n(/^thrown/, 'unlatch')} heads ${n(/^Beheaded/, 'down')}`);
  if (tell) for (const e of r.events) if (/vanguard/.test(e.id + e.other)) console.log((e.tick / 60).toFixed(2), e.type, e.observed, e.inferred ?? '');
}
console.log(arm.padEnd(12), String(price).padStart(3), foes.padEnd(12), `beat them ${won}/${seeds}, left ${(lives / +seeds).toFixed(1)}/${units.length}, harm ${(harm / +seeds).toFixed(1)} |`, out.join(' | '));
process.exit();
