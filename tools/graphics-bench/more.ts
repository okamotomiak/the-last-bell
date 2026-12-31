// Three battles more for same.mjs, with those who are in none of the thirteen scenes: the dead and their company, dwarfs, griffins and giants, and the mountain mages.
// node --experimental-strip-types tools/graphics-bench/more.ts [name …]
import fs from 'node:fs';
import { CACHE, MAKE, pack, record } from './battles.ts';
import type { UnitKind } from '../../src/sim/model.ts';
const open = MAKE.men50, HOME: UnitKind[] = ['vanguard', 'demolitionist', 'knight', 'pikeman', 'griffinKnight'];
MAKE.undead = () => { const m = open(); return { ...m, t: 18, s: { ...m.s, groups: [{ t: 0, count: 26, type: 'zombie' }, { t: .5, count: 4, type: 'warg' }, { t: .5, count: 4, type: 'stealthGrappler' }, { t: .3, count: 3, type: 'sapper' }, { t: .2, count: 2, type: 'zombear' }, { t: .4, count: 2, type: 'necromancer' }] } }; };
MAKE.dwarfs = () => { const m = open(); return { ...m, t: 18, s: { ...m.s, groups: [{ t: 0, count: 12, type: 'axeman' }, { t: .5, count: 8, type: 'footman' }, { t: .5, count: 2, type: 'siegeGiant' }, { t: .5, count: 6, type: 'shield' }] }, b: { ...m.b, units: m.b.units.map((u, i) => ({ ...u, kind: HOME[i % 5], id: `${HOME[i % 5]}-${i + 1}` })) } }; };
MAKE.mages = () => { const m = MAKE.dwarfs(); return { ...m, b: { ...m.b, units: m.b.units.map((u, i) => ({ ...u, ...(i % 3 ? { kind: 'knight' as const, id: `knight-${i + 1}` } : { kind: 'mountainMage' as const, id: `mountainMage-${i + 1}` }) })) } }; };
const names = process.argv.slice(2); fs.mkdirSync(CACHE, { recursive: true }); for (const n of names.length ? names : ['undead', 'dwarfs', 'mages']) { const r = record(n); fs.writeFileSync(`${CACHE}/${n}.json`, pack(r)); console.log(n, `${r.frames.at(-1)?.tick} ticks`); }
