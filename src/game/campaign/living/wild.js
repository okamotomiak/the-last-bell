import { fish, dusk } from './ford.js';
import { birds } from './birds.js';
import { moths, butterfly, bee } from './insects.js';
export async function animals(k, group, m, r) {
  if (['toll', 'cart', 'stair', 'shade', 'flock', 'bridge', 'woodland', 'winter', 'snowHare', 'shelter'].includes(k))
    return birds(k, group, m, r);
  if (k === 'millFish') {
    group.position.set(17.56, 0, 24.245);
    return fish(group, m);
  }
  if (k === 'abbeyBee') {
    group.position.set(-33.797, 1.79, 4.666);
    return bee(group);
  }
  if (k === 'pageBlue') return butterfly(group, true);
  if (k === 'lantern') return moths(group, true);
  if (k === 'candle') return moths(group);
  if (k === 'wings') return butterfly(group);
  if (k === 'honey') return bee(group);
  if (k === 'water') return fish(group, m);
  if (k === 'lights') return dusk(group);
  return () => {};
}
