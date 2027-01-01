import type { Simulation } from './sim.ts';

export const PACKS = {
  arrows: [20,1,'wood','Arrows'], bolts: [12,1,'wood','Crossbow bolts'],
  fire: [6,1,'wood','Fire arrows'], heavy: [4,1,'wood','Ballista bolts'],
  stones: [4,1,'stone','Siege stones'],
} as const;
type Shot = keyof typeof PACKS;
export type Quiver = Partial<Record<Shot, number>>;
export type Supply = { credits: number; rounds: Quiver; spent: number; empty?: Shot };
export function cleanRounds(raw?: Quiver) {
  const q: Quiver = {};
  for (const key of Object.keys(PACKS) as Shot[]) {
    const n = raw?.[key];
    if (n && Number.isInteger(n) && n > 0 && n < PACKS[key][0]) q[key] = n;
  }
  return q;
}
/** Is there one to be had, in store or for money? */
export function hasShot(s: Simulation, kind: Shot): boolean {
  const v = s.s.id === 'long' ? s.realm?.s : undefined, bank = s.supply; if (!v && !bank) return true;
  return !!(v ?? bank!).rounds?.[kind] || (v ? v.stock[PACKS[kind][2]] : bank!.credits) >= PACKS[kind][1];
}
// Pay only on release. Shared partial packs survive wave changes and saving.
export function spendShot(s: Simulation, kind: Shot, id: string, recover = false) {
  const v = s.s.id === 'long' ? s.realm?.s : undefined, bank = s.supply;
  if (!v && !bank) return true;
  if (s.result) return false;
  const rounds = v ? v.rounds ??= {} : bank!.rounds;
  const [size, price, good, label] = PACKS[kind];
  if (!rounds[kind]) {
    if ((v ? v.stock[good] : bank!.credits) < price) {
      const current = v ?? bank!;
      if (current.empty !== kind) {
        current.empty = kind;
        s.emit('order',id,label+' out · need '+price+' '+(v ? good : price === 1 ? 'credit' : 'credits'),s.s.bell);
      }
      return false;
    }
    if (v) v.stock[good] -= price;
    else { bank!.credits -= price; bank!.spent += price; }
    rounds[kind] = size;
    s.emit('order',id,label+' +'+size+' · −'+price+' '+(v ? good : price === 1 ? 'credit' : 'credits'),s.s.bell,{power:price,other:'ammo'});
  }
  const current = v ?? bank!;
  if (current.empty === kind) delete current.empty;
  // A recovered round cannot exceed a full pack.
  if (!recover || rounds[kind] === size) rounds[kind] = rounds[kind]! - 1;
  return true;
}
