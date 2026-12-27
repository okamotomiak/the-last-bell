// What one relief horn is worth to a castle under a wave it can hardly stand. One JSON line per battle.
// node --experimental-strip-types --no-warnings tests/relief-castle.lab.ts part parts horn(0|1) size [seeds]
import { PLANS, shop } from './survival.lab.ts';
import { RAPIER } from './lab.ts';
import { Simulation } from '../src/sim/sim.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { able } from '../src/sim/units.ts';
import { HZ } from '../src/sim/tune.ts';
const [part, parts, horn, size, seeds] = process.argv.slice(2).map(Number);
let j = 0; for (let seed = 1; seed <= (seeds || 6); seed++) for (const plan of ['timber', 'stone', 'mixed', 'field']) { if (j++ % parts !== part) continue;
  const s = shop({ ...newSurvival('normal', seed), wave: 7, credits: 620, stones: 200 }, PLANS[plan]), sc = survivalScenario(s), k = size * (plan === 'field' ? .5 : 1);
  sc.groups = [['footman', 14], ['axeman', 7], ['bowman', 6], ['shield', 4], ['orc', 6], ['captain', 1], ['footman', 10]].map(([type, n], i) => ({ type, count: Math.max(1, Math.round(+n * k)), t: i < 6 ? i * .5 : 22 })) as never; sc.engines = []; sc.weather = { sky: 'day', rain: 0, wind: [0, 0] } as never; sc.calls = { horn } as never; 
  const S = new Simulation(RAPIER, s.blueprint, sc) as InstanceType<typeof Simulation> & { result?: { won: boolean; tick: number; reason: string } }, hits: { tick: number; id: string; lance?: string }[] = [], legs: Record<string, number> = {}; const falls: Record<string, number> = {};
  while (!S.result && S.tick < 200 * HZ) { if (horn && S.tick === (plan === "field" ? 9 : 20) * HZ) S.command({ type: 'summon', who: 'horn' }); S.step(); for (const e of S.drain().events) { if (e.type === 'slam' && e.id.startsWith('relief')) hits.push(e as never); if (e.type === 'fall' && e.id.startsWith('warhorse')) { const w = String(e.inferred).replace(/ \d+/, '').slice(0, 28); falls[w] = (falls[w] ?? 0) + 1; } } for (const u of S.units.list) if (u.type === 'reliefCavalry' && !u.b.gone) { const l = !able(u) ? 'hurt' : !u.mem.ride ? 'foot' : String(u.mem.leg ?? 'old'); legs[l] = (legs[l] ?? 0) + 1; } }
  const last = new Map<string, number>(), gaps: number[] = []; for (const e of hits) { const b = last.get(e.id); if (b) gaps.push(Math.round((e.tick - b) / HZ)); last.set(e.id, e.tick); } const all = Object.values(legs).reduce((a, b) => a + b, 0);
  const own = S.units.list.filter(o => o.side === 'home' && able(o) && !o.mem.called && o.type !== 'warhorse').length, raid = S.units.list.filter(o => o.side === 'raid' && !o.b.gone && o.state !== 'down').length;
  console.log(JSON.stringify({ plan, seed, won: +!!S.result?.won, t: Math.round(S.tick / HZ), why: S.result?.reason, own, of: s.blueprint.units.length, raid, knights: S.units.list.filter(o => o.type === 'reliefCavalry' && able(o)).length, hits: hits.length, broke: hits.filter(e => e.lance === 'broke').length, sword: hits.filter(e => e.lance === 'gone').length, gaps, falls, legs: Object.fromEntries(Object.entries(legs).map(([k, v]) => [k, Math.round(v / all * 100)])) })); S.free(); }
