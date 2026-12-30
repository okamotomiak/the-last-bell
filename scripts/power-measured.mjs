// Writes src/game/guide/powerMeasured.ts from what tests/power-duels.lab.ts and tests/power-shots.lab.ts left in a folder:
//   node scripts/power-measured.mjs <folder> "<month day, year>"
import { readFileSync, writeFileSync } from 'node:fs';
const [, , dir, on] = process.argv, won = {}; let n = 0;
if (!dir || !on) throw new Error('Give the folder and the day of the measurement');
for (let i = 0; i < 4; i++) for (const [a, b, r] of JSON.parse(readFileSync(`${dir}/duel${i}.json`, 'utf8'))) {
  if (a === b) continue; n++;
  for (const [k, v] of [[a, r], [b, 1 - r]]) { (won[k] ??= [0, 0])[0] += v; won[k][1]++; }
}
const read = k => readFileSync(`${dir}/${k}`, 'utf8').trim().split('\n').map(l => l.split(' ')).map(w => [+w[3], +w[6]]);
const aim = { archer: read('archer'), bowman: read('bowman'), mounted: read('mounted'), longbow: read('longbow').filter(a => a[0] >= 14) };
aim.longbow = [...aim.archer.filter(a => a[0] < 14), ...aim.longbow];
const all = Object.entries(aim), at = l => l.find(a => a[0] === 15)[1];
writeFileSync(new URL('../src/game/guide/powerMeasured.ts', import.meta.url), `// Taken from the simulation, not worked out: how often shots hit, and who wins one against one. Written by scripts/power-measured.mjs.
import type { Scored } from './power.ts';

export type Shooter = 'archer' | 'longbow' | 'bowman' | 'mounted';
export const MEASURED: { on: string; hits: Record<Shooter, number>; aim: Record<Shooter, readonly (readonly [metres: number, hits: number])[]>; duels: Partial<Record<Scored, number>> } = {
  on: '${on}',
  /** at 15 metres, on somebody of ordinary build who stands still */
  hits: { ${all.map(([k, l]) => `${k}: ${at(l)}`).join(', ')} },
  aim: {
${all.map(([k, l]) => `    ${k}: [${l.filter(a => a[0] % 2 === 0).map(a => `[${a.join(', ')}]`).join(', ')}],`).join('\n')}
  },
  /** share won of ${n.toLocaleString('en-US')} duels, eight for each pair, four with either of them in the yard first, a draw counting half */
  duels: { ${Object.entries(won).map(([k, [w, t]]) => `${k}: ${+(w / t).toFixed(3)}`).join(', ')} },
};
`);
