// Writes the frozen battles of the film: node battles.mjs. Same yard as game-foot/tests/duel-yard.json, only seeds and rosters differ. Run once; film.mjs reads the JSON.
import fs from 'node:fs'; const here = n => new URL(n, import.meta.url), { id, bp, scenario } = JSON.parse(fs.readFileSync(here('../../tests/duel-yard.json')));
const five = [-3, -1.5, 0, 1.5, 3].map((x, i) => ({ id: 'knight-0' + (i + 1), kind: 'knight', x, y: 0, z: -2 - (i % 2), yaw: 0 }));
const put = (name, seed, groups) => fs.writeFileSync(here(`battles/${name}.json`), JSON.stringify({ id: 'sandbox' /* the campaign yard itself is locked in a new browser */, bp: { ...bp, seed, units: five }, scenario: { ...scenario, groups, seed } }));
put('mix-10387', 10387, [{ t: 0, count: 6, type: 'footman' }, { t: 3, count: 4, type: 'axeman' }, { t: 6, count: 4, type: 'footman' }]);
put('foot-10892', 10892, [{ t: 0, count: 12, type: 'footman' }]);
put('mix-12306', 12306, [{ t: 0, count: 6, type: 'footman' }, { t: 3, count: 4, type: 'axeman' }, { t: 6, count: 4, type: 'footman' }]);
