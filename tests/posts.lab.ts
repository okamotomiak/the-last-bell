// Lists every defender in the real levels and their answers that the posts rule refuses, with the nearest spot that works.
// Run: node --experimental-strip-types --no-warnings tests/posts.lab.ts
import { surfaceAt, unitError, type Blueprint, type Scenario, type Unit } from '../src/sim/model.ts';
import { CAMPAIGN } from '../src/sim/campaign.ts';
import { EARLY } from '../src/sim/challenges/early.ts';
import { LATE } from '../src/sim/challenges/late.ts';
import { CASTLES } from '../src/sim/challenges/castles.ts';
import { EARLY_ANSWERS } from './early.answers.ts';
import { LATE_ANSWERS } from './late.answers.ts';
import { CASTLE_PLANS } from './castle.answers.ts';
import { defense } from './campaign-designs.ts';

const r2 = (v: number) => Math.round(v * 100) / 100;
function spot(u: Unit, bp: Blueprint, s: Scenario, others: Unit[]) {
  for (let r = 0.25; r <= 3; r += 0.25) for (let k = 0; k < 16; k++) {
    const x = r2(u.x + Math.cos((k * Math.PI) / 8) * r), z = r2(u.z + Math.sin((k * Math.PI) / 8) * r), v = { ...u, x, z, y: surfaceAt(x, z, bp.pieces, s.terrain) };
    if (!unitError(v, bp.pieces, others, s)) return `${x}, ${z}`;
  }
  return 'none within 3 m';
}
const sets: [string, Scenario, Record<string, Blueprint>][] = [];
for (const [id, s] of Object.entries(CAMPAIGN)) sets.push([id, s, { starter: s.starter, defense: defense(s) }]);
for (const [id, s] of Object.entries(EARLY)) { const a = EARLY_ANSWERS[id]; sets.push([id, s, { starter: s.starter, best: a.best, other: a.other, ...Object.fromEntries(a.wrong.map((w, i) => [`wrong${i}`, w.bp])) }]); }
for (const [id, s] of Object.entries(LATE)) { const a = LATE_ANSWERS[id]; sets.push([id, s, { starter: s.starter, best: a.best, other: a.other, ...Object.fromEntries(a.wrong.map((w, i) => [`wrong${i}`, w.bp])) }]); }
for (const [id, s] of Object.entries(CASTLES)) sets.push([id, s, { starter: s.starter, ...Object.fromEntries(Object.entries(CASTLE_PLANS[id]).map(([k, p]) => [k, p.bp])) }]);
let bad = 0;
for (const [id, s, bps] of sets) for (const [name, bp] of Object.entries(bps)) {
  const ok: Unit[] = [];
  for (const u of bp.units ?? []) {
    const why = unitError(u, bp.pieces, ok, s);
    if (why) { bad++; console.log(`${id} ${name} ${u.id} at ${r2(u.x)}, ${r2(u.z)} (y ${r2(u.y)}): ${why.split('.')[0]} -> ${spot(u, bp, s, ok)}`); } else ok.push(u);
  }
}
console.log(`${bad} defenders refused`);
