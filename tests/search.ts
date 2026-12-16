import { run } from './lab.ts';
import { D, row } from './designs.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { cost, placementError, runError } from '../src/sim/model.ts';
const [, , id, mass] = process.argv,
  s = structuredClone(SCENARIOS[id]);
if (mass)
  s.impacts.forEach((i) => {
    i.mass = +mass;
  });
const st = (n: number, z: number, dx: number, yaw = 0) => row('stone', n, (-(n - 1) * dx) / 2, dx, z, yaw),
  po = (n: number, z: number, dx = 0.775) => row('post', n, (-(n - 1) * dx) / 2, dx, z),
  be = (z: number) => row('beam', 2, -1.3, 2.6, z);
type P = ReturnType<typeof row>;
const first: [string, P][] = [],
  second: [string, P][] = [['-', []]];
if (id === 'steps') {
  for (const z of [0.9, -0.2, -1.15, -2.1, -2.5, -3, -3.6, -4.2]) {
    first.push([`row5@${z}`, st(5, z, 1.05)], [`turn8@${z}`, st(8, z, 0.65, 90)], [`turn7@${z}`, st(7, z, 0.75, 90)]);
    second.push([`row5@${z}`, st(5, z, 1.05)], [`turn7@${z}`, st(7, z, 0.75, 90)], [`row4@${z}`, st(4, z, 1.05)]);
  }
} else {
  for (const z of [-2.4, -3, -3.6, -4.1, 1]) {
    first.push([`po9@${z}`, po(9, z)], [`po9+be@${z}`, [...po(9, z), ...be(z)]], [`po7@${z}`, po(7, z, 1)]);
    second.push([`po7@${z}`, po(7, z, 1)], [`po4@${z}`, po(4, z, 1.6)], [`be@${z}`, be(z)]);
    if (id === 'bell') {
      first.push([`st6@${z}`, st(6, z, 1.1)], [`turn9@${z}`, st(9, z, 0.75, 90)]);
      second.push([`st6@${z}`, st(6, z, 1.1)], [`st3@${z}`, st(3, z, 2)], [`turn4@${z}`, st(4, z, 1.4, 90)]);
    }
  }
}
let n = 0;
const win: string[] = [];
for (const [a, p] of first)
  for (const [b, q] of second)
    for (const f of id === 'steps' ? ['rope' as const] : ['rope' as const, 'iron' as const]) {
      const bp = D(id, [...p, ...q], f);
      if (runError(bp, s) || bp.pieces.some((x) => placementError(x, bp.pieces, s))) continue;
      n++;
      const r = run(bp, s);
      if (r.result!.won) win.push(`${'*'.repeat(r.result!.stars).padEnd(3)} ${cost(bp)} ${a} ${b} ${f}`);
    }
console.log(id, mass ?? '', 'legal', n, 'wins', win.length, '3-star', win.filter((w) => w.startsWith('***')).length);
console.log(
  win
    .sort()
    .reverse()
    .filter((w) => w.startsWith('***'))
    .sort((a, b) => +a.slice(4).split(' ')[0] - +b.slice(4).split(' ')[0])
    .slice(0, 14)
    .join('\n'),
);
