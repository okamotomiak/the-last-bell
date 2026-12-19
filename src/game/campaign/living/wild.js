import { fish, dusk } from './ford.js';
import { birds } from './birds.js';
import { moths, butterfly, bee } from './insects.js';
export async function animals(k, group, m, r) {
  if (['toll', 'cart', 'stair', 'shade', 'flock'].includes(k)) return birds(k, group, m, r);
  if (k === 'candle') return moths(group);
  if (k === 'wings') return butterfly(group);
  if (k === 'honey') return bee(group);
  if (k === 'water') return fish(group, m);
  if (k === 'lights') return dusk(group);
  return () => {};
}
