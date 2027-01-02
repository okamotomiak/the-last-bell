// What a mason is worth: the same castle against the same raid with nobody more, with masons, and with archers or guards for about the same money.
// node --experimental-strip-types tests/mason.lab.ts <part> <of> <out.jsonl> [army:wave:credits,...] [seeds] [maps] [variants none,mason1,mason3,archer3,guard3]
// Start one process per core, each with its own part and file. Battles that are already in the file are skipped.
// @ts-nocheck
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { run } from './lab.ts';
import { shop } from './purse.lab.ts';
import { endlessPlan } from './need.lab.ts';
import { nextId, surfaceAt, unitError } from '../src/sim/model.ts';
import { applyResult, newSurvival, rebuildBill, repairCost, survivalScenario } from '../src/sim/survival.ts';

/** More people on the ground behind the line, the same places whoever they are. Room in the shelters is not counted. */
export function join(s, kind, n, z = -3.4) {
  const units = [...s.blueprint.units], sc = { ...survivalScenario(s), crew: undefined };
  for (let k = 0; k < n; k++) for (let i = 0; i < 60; i++) {
    const r = i && .3 + i * .07, x = [1.6, -1.6, 0][k % 3] + r * Math.cos(i * 2.4), zz = z + r * Math.sin(i * 2.4), u = { id: nextId(kind, units), kind, x, y: surfaceAt(x, zz, s.blueprint.pieces, sc.terrain), z: zz, yaw: 0 };
    if (u.y > surfaceAt(x, zz, [], sc.terrain) + .1 || Math.hypot(x - sc.bell[0], zz - sc.bell[2]) < .8 || unitError(u, s.blueprint.pieces, units, sc)) continue;
    units.push(u); break;
  }
  return { ...s, blueprint: { ...s.blueprint, units } };
}
/** What the masons did, out of the events of a battle. */
export const jobs = events => { const mine = events.filter(e => /^mason-/.test(e.id) || /^mason-/.test(e.other ?? '')), n = re => mine.filter(e => re.test(e.observed)).length;
  return { tied: n(/ tied /), shored: n(/shored up/), doused: mine.filter(e => e.type === 'doused').length, filled: n(/filled.*hole/i), braced: n(/ braced /), plugged: n(/filled the gap/), died: mine.filter(e => e.type === 'down' && /^mason-/.test(e.id)).length }; };
export function castle(map, army, wave, credits, seed, style = ['even', 'bows', 'blades'][seed % 3]) {
  const list = endlessPlan(map, style).filter(i => i[0] !== 'mason');
  return shop({ ...newSurvival('normal', seed * 101, army, false, map), wave, credits }, list, true);
}
export function fight(s, opt) {
  // how the masons spend their time, in seconds of one of them
  const spent = {}, look = sim => { if (sim.tick % 30) return; for (const u of sim.units.home) if (u.type === 'mason' && !u.b.gone && u.state !== 'down') { const k = u.engine ? 'engine' : u.state === 'repair' ? /^Going/.test(u.reason) ? 'walk' : 'work' : u.mem.job === 'flee' ? 'flee' : u.state === 'fight' ? 'fight' : 'idle'; spent[k] = (spent[k] ?? 0) + .5; } };
  const r = run(s.blueprint, survivalScenario(s), opt, look), survey = r.sim.survey(), tick = r.result.tick;
  const after = applyResult(s, { won: r.result.won, reason: r.result.reason, tick, events: r.events, survey, frameIntact: r.result.frameIntact }), h = after.history.at(-1); r.sim.free?.();
  const bill = rebuildBill(after).total;
  return { won: r.result.won, reason: r.result.reason, t: Math.round(tick / 60), men: s.blueprint.units.length, fell: h.fell, down: h.down, lost: h.lost, built: s.blueprint.pieces.length, repair: Math.round(repairCost(after)), bill: Math.round(bill), ...jobs(r.events), spent, events: r.events };
}
if (process.argv[1]?.endsWith('mason.lab.ts')) {
  const [, , part, of, out, sets = 'classic:8:1300,infernal:8:1300,fantasy:8:1300', seeds = '1,2,3,4', maps = 'yard,split,ruins,orchard', variants = 'none,mason1,mason3,archer3,guard3'] = process.argv;
  const key = j => [j.map, j.army, j.wave, j.credits, j.seed, j.who].join(), done = new Set(existsSync(out) ? readFileSync(out, 'utf8').trim().split('\n').filter(Boolean).map(l => key(JSON.parse(l))) : []), todo = [];
  for (const seed of seeds.split(',').map(Number)) for (const s of sets.split(',')) for (const map of maps.split(',')) for (const who of variants.split(',')) { const [army, wave, credits] = s.split(':'); todo.push({ map, army, wave: +wave, credits: +credits, seed, who }); }
  for (let i = +part; i < todo.length; i += +of) { const j = todo[i]; if (done.has(key(j))) continue; const t0 = performance.now(), base = castle(j.map, j.army, j.wave, j.credits, j.seed), [, kind, n] = /^([a-zA-Z]+)(\d*)$/.exec(j.who), { events, ...r } = fight(n ? join(base, kind, +n) : base);
    appendFileSync(out, JSON.stringify({ ...j, ...r, ms: Math.round(performance.now() - t0) }) + '\n'); }
  process.exit();
}
