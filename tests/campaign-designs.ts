import { plan, type PutUnit, type Put } from '../src/sim/layout.ts';
import type { Scenario } from '../src/sim/model.ts';
export function defense(s: Scenario) {
  const units: PutUnit[] = s.starter.units.map(({ kind, x, z }) => [kind, x, z]);
  const pieces: Put[] = s.starter.pieces.map(({ kind, x, z }) => [kind, x, z]);
  if (
    !['The Postern Gate', 'Millford Bridge', 'The Burning Fields', 'Greywater Ford', 'Hearth Abbey'].includes(s.name)
  ) {
    for (const sign of [-1, 1]) {
      for (const z of [-4.14, -3.29]) for (const x of [1.7, 2.55, 3.4, 4.25]) units.push(['archer', sign * x, z]);
      for (const x of [1.78, 2.66]) units.push(['guard', sign * x, -2.22]);
    }
    return plan(s, pieces, 'rope', units);
  }
  switch (s.name) {
    case 'The Postern Gate':
      for (const side of [-1, 1]) for (const x of [2.27, 3.04]) pieces.push(['post', side * x, -1.5]);
      units.push(['guard', 0, -3.2]);
      break;
    case 'Millford Bridge':
      for (const side of [-1, 1]) {
        units.push(['archer', side * 2.48, -0.68], ['archer', side * 3.5, -0.68], ['guard', side * 0.78, -0.66]);
      }
      break;
    case 'The Burning Fields':
      for (const side of [-1, 1]) {
        for (const x of [1.4, 2.28, 3.14, 4.12]) units.push(['archer', side * x, -3.9]);
        units.push(['guard', side * 2.68, -0.1]);
        pieces.push(['caltrops', side * 2.42, 2]);
      }
      break;
    case 'Greywater Ford':
      for (const side of [-1, 1]) {
        for (const x of [1.24, 2.12, 4.21, 5.16]) units.push(['archer', side * x, -3.68]);
        units.push(['archer', side * 4.72, -2.45], ['guard', side * 2.37, -1.54]);
        pieces.push(['caltrops', side * 1.21, 2.31]);
      }
      break;
    case 'Hearth Abbey':
      units.push(['guard', -2.71, -1.48]);
      for (const x of [-1.28, -0.43, 0.43, 1.28]) units.push(['archer', x, 0.18]);
      for (const side of [-1, 1]) units.push(['archer', side * 3.14, -3.59]);
  }
  return plan(s, pieces, 'rope', units);
}
