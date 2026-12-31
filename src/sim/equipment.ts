import type { UnitKind } from './model.ts';

// One purchase per individual. Long Siege uses the same price in wood.
export const equipment = {
  archer: { name: 'Steel breastplate', cost: 3, effect: '35% chance to turn aside an arrow.' },
  longbow: { name: 'Horn-tipped bow', cost: 1, effect: 'Adds 5 m of range before weather.' },
  crossbow: { name: 'Geared windlass', cost: 5, effect: 'Winds the string in 25% less time.' },
  guard: { name: 'Spiked shield', cost: 5, effect: 'Every fourth strike bashes for 2 damage, even on a miss.' },
  pikeman: { name: 'Winged spearhead', cost: 2, effect: 'Deals 2 extra damage when a charging foe runs onto the point.' },
  knight: { name: 'Greatsword', cost: 10, effect: 'A hit also cuts one adjacent enemy for 1 damage.' },
  griffinKnight: { name: 'Racing saddle', cost: 3, effect: 'Raises top flight speed by 25%.' },
  vanguard: { name: 'Steel axe edges', cost: 5, effect: 'Heavy blows deal 4 damage and hit golem limbs 35% harder.' },
  mason: { name: 'Master tools', cost: 4, effect: 'Repairs and fills tunnels 35% faster.' },
  villager: { name: 'Pack frame', cost: 2, effect: 'Walks 25% faster carrying supplies.' },
  demolitionist: { name: 'Shrapnel bands', cost: 4, effect: 'Adds 1 damage to troops caught in the blast.' },
  mountainMage: { name: 'Lodestone harness', cost: 4, effect: 'Conjured boulders weigh 30% more.' },
} satisfies Record<UnitKind, {name:string; cost:number; effect:string}>;

export function canEquip(kind: string): kind is UnitKind {
  return Object.hasOwn(equipment, kind);
}
