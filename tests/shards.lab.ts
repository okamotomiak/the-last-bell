// Breaks one stone many times over and says what comes of it. node --experimental-strip-types tests/shards.lab.ts
import { fills, shatter, solid } from '../src/sim/shards.ts';
for (const size of [[.9, .5, .5], [1.4, .7, .7], [1.8, .5, .5], [1.4, .12, 1.2]] as [number, number, number][]) for (const n of [2, 3, 4, 6]) {
  const seen = new Set<string>(), worst: number[] = []; let got = 0, small = 9;
  for (let i = 0; i < 200; i++) { const parts = shatter({ of: size, cuts: [] }, [(i / 200 - .5) * size[0], .1, size[2] / 2], n, i * 17); got += parts.length; const v = parts.map(p => solid(p)!.volume); worst.push(Math.abs(v.reduce((a, b) => a + b, 0) / (size[0] * size[1] * size[2]) - 1)); small = Math.min(small, ...v); seen.add(parts.map(p => fills(p).toFixed(2)).join()); }
  console.log(size.join('x'), 'asked', n, 'got', (got / 200).toFixed(2), 'smallest', small.toFixed(3), 'volume off by', Math.max(...worst).toExponential(1), 'different', seen.size);
}
