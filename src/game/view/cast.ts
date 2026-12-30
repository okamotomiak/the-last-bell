// The battlefield and the condition panel must pick the same body, including on replay.
import { hash } from '../../sim/math.ts';
import type { RaiderType, UnitKind } from '../../sim/model.ts';
import type { BodyMeta } from '../../sim/tune.ts';

const idHash = new Map<string, number>();
export const seedOf = (id: string) => {
  let h = idHash.get(id);
  if (h === undefined) {
    let n = 7;
    for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) | 0;
    idHash.set(id, (h = hash(n, 11)));
  }
  return h;
};

/** Villagers, picked by seed: men in straw hats, caps and bare heads, women in skirts with scarves and braids. */
export const outfits = [
  ['#c48a45', '#e6dcc4', '#5d4c3a', 'straw', '#4f9c82', '#6b4a2c', ''],
  ['#4f8f7c', '#e6dcc4', '', 'scarf', '#d6943c', '#8a5a30', '#8a6a48'],
  ['#8c6a4a', '#d8c79c', '#4a5550', 'cap', '#d6943c', '#3c2a20', 'w'],
  ['#d9cba6', '#efe7d3', '', 'straw', '#c07a3a', '#a9713a', '#5f7f86'],
  ['#5f7f86', '#e0d8c2', '#6b5a45', 'hair', '#a2672f', '#a2672f', 'w'],
  ['#c98f45', '#efe7d3', '', 'scarf', '#4f9c82', '#4a3022', '#6f5b48'],
  ['#a8a17c', '#e6dcc4', '#5b4636', 'straw', '#8a5a3a', '#2f2420', ''],
  ['#7d5f52', '#e6dcc4', '', 'hair', '#c58f48', '#c58f48', '#4f8f7c'],
] as const;

export const villagerIndex = (seed: number) => Math.floor(seed * 997) % outfits.length;
// A standing guard can rejoin village life without a prior civilian outfit.
// Use the first workman's outfit if that soldier's seed would switch models.
export function villagerSeed(id: string) {
  const seed = seedOf(id);
  return id.startsWith('villager-') || outfits[villagerIndex(seed)][2] ? seed : 0;
}
/** Whose way of standing, walking and fighting he has. */
export const movesLike = <T extends string | undefined>(type: T) => (type === 'blackKnight' ? 'knight' : type) as T;
/** The three bodies an orc can have, with an axe or a bow: the plain one, one with the build and bone trophies of Ungar and a lean cloaked one like Kael. Seed 0 is the plain one, as on the portraits. Made by art/orc-kin.mjs. */
export const ORCS = ['orc', 'orcUngar', 'orcKael'] as const;
const orcBody = (seed: number) => ORCS[Math.floor(seed * 613) % ORCS.length];
// Outfits with a skirt have no trouser colour (third entry).
export const actorName = (type: UnitKind | RaiderType, seed: number) =>
  type === 'villager' && !outfits[villagerIndex(seed)][2] ? 'goodwife' : type === 'longbow' ? 'bowman' : type === 'orc' || type === 'orcbow' ? orcBody(seed) : type === 'blackKnight' ? 'knight' : type; // the black knight is a knight in other colours, the orc archer is an orc with a bow
/** Whether the model of this body is of a woman: the archers, the grapplers, and the villagers in skirts. */
export const woman = (b: Pick<BodyMeta, 'id' | 'type' | 'nameId'>) => b.type === 'archer' || b.type === 'stealthGrappler' || b.type === 'villager' && actorName('villager', b.nameId ? villagerSeed(b.nameId) : seedOf(b.id)) === 'goodwife';
