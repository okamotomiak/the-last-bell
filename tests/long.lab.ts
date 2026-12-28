// A plain player for balancing the Long Siege: a list of things to have, in order. Every two seconds it buys the first one that is missing, studies the next idea and mends what is worn.
// node --experimental-strip-types tests/long.lab.ts normal 1 3 wall [minutes] [say] [map]
import { RAPIER } from './lab.ts';
import { Simulation } from '../src/sim/sim.ts';
import { autoFasten, isTrap, nextId, placementError, restY, type FastenKind, type Kind, type Piece, type Unit, type UnitKind } from '../src/sim/model.ts';
import { PRICE, IDEAS, SITE, lockOf, longScenario, newVillage, open, short, tieLock, type Ledger, type Level, type Village } from '../src/sim/village.ts';
import { LONG_GROUNDS, longGround, type LongMap } from '../src/sim/longMaps.ts';

type Item = [Kind | UnitKind, number, number, number?];
const line = (k: Kind, x0: number, x1: number, n: number, z: number): Item[] => Array.from({ length: n }, (_, i): Item => [k, x0 + ((x1 - x0) * i) / (n - 1), z]);
const wall = (k: Kind, n: number, m: number, z = 6): Item[] => [...line(k, -4.35, 4.35, n, z), ...line(k, -12.05, -8.05, m, z), ...line(k, 8.05, 12.05, m, z)];
const deck = (x: number, z: number): Item[] => [['post', x - 1.05, z - 0.3], ['post', x + 1.05, z - 0.3], ['post', x - 1.05, z + 0.3], ['post', x + 1.05, z + 0.3], ['plank', x, z]];
const START: Item[] = [['farm', 5.5, -4.5], ['house', -9, -8], ['quarry', -5.5, -4.2], ['barracks', 13, -8], ['guard', 0, -3.5], ['guard', -1.2, -3.6], ['study', 9.5, -8], ['archer', 2, -2], ['farm', 9.5, -4.5], ['archer', -2, -2], ['guard', 1.2, -3.6]];
const LATER: Item[] = [['lumber', -9.5, -4.5], ['house', -9, -11.5], ['store', -5, -11.5], ['house', -12.5, -8], ['farm', 13, -4.5], ['quarry', -13, -4.5], ['house', -12.5, -11.5], ['healer', 1.2, -11.5], ['lumber', 9, -11.5], ['house', 4, -11.5], ['house', 12.8, -11.5], ['store', -1.6, -11.5]];
const troops = (n: number): Item[] => Array.from({ length: n }, (_, i): Item => [(['archer', 'guard', 'crossbow', 'mason', 'knight', 'archer', 'knight', 'crossbow'] as const)[i % 8], ((i * 1.7) % 9) - 4.5, -2.5 + ((i * 0.9) % 3.4)]);
const chunk = (a: Item[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const weave = (...l: Item[][][]): Item[] => { const out: Item[] = []; for (let i = 0; l.some(x => x.length > i); i++) for (const x of l) if (x[i]) out.push(...x[i]); return out; };
const ENGINES: Item[] = [['ballista', 0, 1], ['mangonel', 3, 0], ['ballista', -4, 1], ['mangonel', -3, -1], ['ballista', 4, 2]], TRAPS: Item[] = [['caltrops', 0, 8.6], ['caltrops', -10, 8.6], ['caltrops', 10, 8.6], ['pit', -2, 8.6], ['pit', 2, 8.6], ['oil', 3.8, 8.4], ['oil', -3.8, 8.4]];
export const PLANS: Record<string, { list: Item[]; ideas: string[] }> = {
  people: { list: weave([START], chunk(troops(40), 3), chunk(LATER, 1)), ideas: ['armour', 'crops', 'fletching', 'crossbows', 'masons', 'knights', 'healing', 'lofts', 'saws', 'picks'] },
  timber: { list: weave([START], [wall('post', 12, 6)], chunk(troops(40), 3), chunk(LATER, 1), chunk([...ENGINES, ...TRAPS], 1), [[], [], [], wall('post', 12, 6, 4.4)]), ideas: ['masons', 'fletching', 'spikes', 'saws', 'crops', 'armour', 'rocks', 'ballista', 'crossbows', 'healing', 'gates', 'iron', 'pits', 'mangonel', 'knights', 'oil', 'lofts', 'picks', 'logs'] },
  stone: { list: weave([START], chunk(LATER, 1).slice(0, 2), [[], [], wall('stone', 10, 5)], chunk(troops(40), 3), [[], [], [], wall('stone', 10, 5)], chunk(LATER, 1).slice(2), chunk([...ENGINES, ...TRAPS], 1)), ideas: ['masonry', 'masons', 'fletching', 'mortar', 'picks', 'saws', 'armour', 'crops', 'rocks', 'ballista', 'crossbows', 'healing', 'mangonel', 'knights', 'spikes', 'pits', 'lofts'] },
  line: { list: [], ideas: ['masons', 'fletching', 'spikes', 'saws', 'crops', 'armour', 'rocks', 'ballista', 'crossbows', 'healing', 'pits', 'mangonel', 'knights', 'lofts', 'picks'] }, // the wall and the posts follow the map, see `lined`
  idle: { list: [['barracks', 13, -8], ['guard', 0, -3.5], ['guard', 1, -3.5]], ideas: [] },
};
/** The timber plan with its wall where this ground is narrowest, and the soldiers right behind it. */
function lined(map?: LongMap): Item[] {
  const g = longGround(map), rocks = g.terrain().filter(t => t.as !== 'tree' && t.as !== 'step' && t.h[1] * 2 > 1.5), wet = g.moats?.() ?? [], M = 0.25;
  const at = (z: number) => {
    const shut = [...rocks.filter(t => Math.abs(t.c[2] - z) < t.h[2] + 0.1).map(t => [t.c[0] - t.h[0], t.c[0] + t.h[0]]), ...wet.filter(m => z > m.z0 - M && z < m.z1 + M).map(m => [m.x0 - M, m.x1 + M])].sort((a, b) => a[0] - b[0]), xs: number[] = []; let from = -15;
    for (const [a, b] of [...shut, [15, 99]]) { const w = Math.min(a, 15) - from; if (w > 0.45) { const n = Math.max(1, Math.ceil((w - 0.42) / 0.775) + 1); for (let i = 0; i < n; i++) xs.push(+(n === 1 ? from + w / 2 : from + 0.21 + (i * (w - 0.42)) / (n - 1)).toFixed(3)); } from = Math.max(from, b); }
    return xs;
  };
  let z = 6, xs = at(6); for (let k = 3; k <= 12; k += 0.5) if (at(k).length < xs.length) { z = k; xs = at(k); }
  const posts = (dz: number): Item[] => [...xs].sort((a, b) => Math.abs(a) - Math.abs(b)).map(x => ['post', x, z + dz]);
  const men = troops(40).map(([k, , ], i): Item => [k, xs[Math.floor((((i * 7) % 16) + 0.5) / 16 * xs.length)], z - 2.6 - (i % 3) * 0.8]);
  return weave([START], [posts(0)], chunk(men, 3), chunk(LATER, 1), chunk([['ballista', 0, z - 4], ['mangonel', 3, z - 4.4], ['caltrops', xs[0], z + 2], ['caltrops', 0, z + 2], ['caltrops', xs[xs.length - 1], z + 2], ['ballista', -4, z - 4]], 1), [[], [], [], posts(-1.6)]);
}
const near = (a: Piece | Unit, x: number, z: number) => Math.hypot(a.x - x, a.z - z) < 0.35;
export function play(level: Level, seed: number, plan: string, minutes = 60, say = false, map?: LongMap, start?: Partial<Village['stock']>) {
  const { village, blueprint } = newVillage(level, seed, 'classic', false, map); Object.assign(village.stock, start); const land = longScenario(village), s = new Simulation(RAPIER, blueprint, land), { ideas } = PLANS[plan], list = plan === 'line' ? lined(map) : PLANS[plan].list, log: string[] = [], why: Record<string, number> = {}, t0 = performance.now(); let L: Ledger = s.realm!.report(true)!.ledger, worst = 0, waits = '', posted = new Set(['guard-1']), lost = 0, raised = 0, told = -1, peakB = 0;
  while (!s.ended && s.tick < minutes * 3600) {
    if (s.tick % 120 === 1) {
      const bp = s.survey(), k = L.known, have = L.stock; waits = ''; const gone = new Set<string>();
      if (!L.study && L.hands && Object.keys(L.sites).some(i => i.startsWith('study') && L.sites[i].done >= 1)) { const i = ideas.map(x => IDEAS.find(y => y.id === x)!).find(x => open(x, k)); if (i && !short(have, i.price)) s.command({ type: 'study', id: i.id }); }
      if (!L.left && s.bodies.some(b => !b.gone && b.wear > 0.15)) s.command({ type: 'mend', id: null });
      for (const u of bp.units) if (u.kind !== 'villager' && !posted.has(u.id)) { const nth = [...posted].filter(i => i.startsWith(u.kind)).length, to = list.filter(i => i[0] === u.kind)[nth]; posted.add(u.id); if (to) s.command({ type: 'move', ids: [u.id], x: to[1], y: 0, z: to[2] }); }
      const counts: Record<string, number> = {}, flat: Piece[] = []; let n = 0, folk = L.villagers - Object.values(L.sites).reduce((n, o) => n + (o.queue?.length ?? 0), 0); // whoever is ordered no longer counts as a worker
      for (const [kind, x, z, yaw = 0] of list) {
        if (lockOf(kind, k) || n > 8) continue;
        if (kind === 'archer' || kind === 'guard' || kind === 'mason' || kind === 'crossbow' || kind === 'knight') {
          counts[kind] = (counts[kind] ?? 0) + 1; if (bp.units.filter(u => u.kind === kind).length + Object.values(L.sites).reduce((n, o) => n + (o.queue ?? []).filter(q => q === kind).length, 0) >= counts[kind] || gone.has(kind)) continue; const jobs = Object.keys(L.sites).reduce((n, i) => n + SITE[i.replace(/-\d+$/, '') as 'farm'].hands, 0), army = L.people - folk; if (folk <= (army < 3 + L.wave * 1.1 ? Math.min(6, jobs) : Math.min(16, jobs))) { waits = 'people'; continue; } if (short(have, PRICE[kind])) { waits = `${kind} ${short(have, PRICE[kind])}`; break; }
          const hall = Object.keys(L.sites).find(i => i.startsWith('barracks') && L.sites[i].done >= 1 && (L.sites[i].queue ?? []).length < 3); if (!hall) { waits = 'barracks'; continue; }
          gone.add(kind); s.command({ type: 'train', id: hall, kind }); folk--; n++; L = s.realm!.report(true)!.ledger; Object.assign(have, L.stock); continue;
        }
        const kk = kind as Kind, g: Piece = { id: 'g', kind: kk, x, y: 0, z, yaw }; g.y = restY(g, flat, land.terrain); flat.push({ ...g, id: `g${flat.length}` }); if (bp.pieces.some(p => p.kind === kk && near(p, x, z) && Math.abs(p.y - g.y) < 0.5)) continue; if (L.left && z > 3) continue;
        const p: Piece = { ...g, id: `${kk}-${Math.max(L.used[kk] ?? 0, +nextId(kk, bp.pieces).split('-')[1] - 1) + 1}` }; p.y = restY(p, bp.pieces, land.terrain); const e = placementError(p, bp.pieces, land, bp.rubble); if (Math.abs(p.y - g.y) > 0.3 || e) { why[`${kk} ${e}`] = (why[`${kk} ${e}`] ?? 0) + 1; continue; }
        if (short(have, PRICE[kk])) { waits = `${kk} ${short(have, PRICE[kk])}`; break; } const tie: FastenKind = kk === 'stone' ? (tieLock('mortar', k) ? 'rope' : 'mortar') : 'rope', pieces = [...bp.pieces, p];
        s.command({ type: 'build', pieces: [p], fastenings: isTrap(kk) ? [] : autoFasten([p.id], pieces, bp.fastenings, land.terrain, tie).map((f, i) => ({ ...f, id: `t${s.tick}-${p.id}-${i}` })), units: [] }); bp.pieces.push(p); n++; L = s.realm!.report(true)!.ledger; Object.assign(have, L.stock);
      }
    }
    const a = performance.now(); s.step(); worst = Math.max(worst, performance.now() - a); if (s.tick % 30 === 0) L = s.realm!.report(true)!.ledger; peakB = Math.max(peakB, s.bodies.length);
    for (const d of s.drains()) for (const e of d.events) { if (e.type === 'refused') why[e.observed] = (why[e.observed] ?? 0) + 1; if (e.type === 'wrecked') lost++; if (e.type === 'raised') raised++; if (say && ['wave', 'wrecked', 'learnt', 'raised', 'hide', 'capture-start', 'down', 'refused'].includes(e.type)) log.push(`    ${(e.tick / 60).toFixed(0)} ${e.observed}`); }
    if (L.wave !== told && s.tick > 60) { told = L.wave; const u = s.units.home.filter(u => able(u) && u.type !== 'villager'); log.push(`  ${(s.tick / 3600).toFixed(1).padStart(4)}m wave ${String(L.wave).padStart(2)} people ${L.people}/${L.room} (${L.villagers} v) ${Object.entries(u.reduce<Record<string, number>>((m, x) => ({ ...m, [x.type]: (m[x.type] ?? 0) + 1 }), {})).map(x => x.join(' ')).join(', ')} | ${Object.values(L.stock).map(Math.round)} +${Object.values(L.income).map(n => n.toFixed(1))} ideas ${L.known.length} lost ${lost}/${raised} bodies ${s.bodies.length} left ${L.left} wants ${waits} next ${Object.entries(L.coming.people).map(x => x.join(' '))} ${L.coming.engines}`); }
  }
  return { t: s.tick / 3600, wave: L.wave, ideas: L.known.length, downed: L.downed, log, why, ms: (performance.now() - t0) / s.tick, worst, peakB, reason: s.result?.reason ?? 'still standing', save: { village: s.realm!.save(), blueprint: { ...s.bp, ...s.survey() } } };
}

const able = (u: { b: { gone: boolean }; state: string }) => !u.b.gone && u.state !== 'down';
if (process.argv[1]?.endsWith('long.lab.ts')) {
  const [, , level = 'normal', from = '1', n = '2', plans = 'timber', minutes = '60', say = '', map] = process.argv;
  for (const p of plans.split(',')) for (let i = 0; i < +n; i++) { const r = play(level as Level, +from + i, p, +minutes, say === 'all', map as LongMap); console.log(`${map ?? 'pass'} ${p} ${level} seed ${+from + i}: ${r.t.toFixed(1)} min, wave ${r.wave}, ideas ${r.ideas}, down ${r.downed}, ${r.reason} | ${r.ms.toFixed(2)} ms/tick worst ${r.worst.toFixed(0)} bodies ${r.peakB}`); if (say) console.log(r.log.join('\n'), '\n', JSON.stringify(r.why)); }
}
