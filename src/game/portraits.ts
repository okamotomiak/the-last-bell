// Woodcut portraits of the raiders, for the wave list and the card that introduces each new one.
import { isKind } from '../sim/model.ts';
import { FIGHTERS, INFERNAL } from '../sim/roster.ts';
import type { Army } from '../sim/armies.ts';
import type { Style } from '../sim/commander.ts';
import type { RaiderType } from '../sim/model.ts';
// Commanders can be off the field. Their likeness follows the army and tactics, independent of which troops spawn.
export const commanderPortrait = (army: Exclude<Army, 'zombies'>, style: Style) => `/ui/commanders/${army}-${style}.webp`;

export const PORTRAITS: RaiderType[] = [...INFERNAL, 'warg', 'zombie', 'orc', 'orcbow', 'troll', 'golem', 'dornak', 'zombear', 'footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'blackKnight', 'crew', 'torch', 'sapper', 'stealthGrappler', 'mountedArcher', 'batSwarm', 'powderGoblin', 'siegeGiant', 'necromancer', 'harpy', 'wyvern', 'reliefCavalry', 'giantEagle'];
export const portrait = (type: string) => ((PORTRAITS as string[]).includes(type) ? `/ui/raiders/${type}.webp` : null);
// Small portraits share the same crop across the dock, guide and inspectors.
const toolbarUnits = new Set<string>([...FIGHTERS, 'reliefCavalry', 'giantEagle']);
export const unitPortrait = (type: string) => toolbarUnits.has(type) ? `/ui/units/${type}.webp` : null;
// The build dock and recent tools share one woodcut per placeable kind.
/** Standalone illustrations in ui/guide for subjects without a matching build or unit portrait. */
export const CUTS = ['iron', 'tackle', 'griffin', 'mortar', 'hinge', 'ring', 'smokePot', 'brazier', 'powderKeg', 'tree', 'swing-stone', 'swing-deck', 'villager', 'warhorse', 'bayHorse', 'catapult', 'trebuchet', 'bolt', 'raidVolley', 'ram', 'tower', 'bastion', 'ladder', 'wounds', 'morale', 'tiring', 'formations', 'promotions'];
/** The woodcut of a thing by its name: hardware, a load on ropes, a tree. */
export const woodcut = (name: string) => `/ui/${CUTS.includes(name) ? 'guide' : 'build'}/${name}.webp`;
/** The ink mark of a group in the build bar: 'Engines & Traps' is in EnginesTraps.webp. */
export const categoryPicture = (name: string) => `/ui/categories/${name.replace(/\W/g, '')}.webp`;
export const buildPicture = (kind: string) => unitPortrait(kind) ?? (['powderKeg', 'brazier', 'smokePot'].includes(kind) ? woodcut(kind) : `/ui/build/${kind}.webp`);
// Designer names predate the split between a round log and a sawn beam.
// Keep the saved tool keys intact and translate at the artwork boundary.
const workshopArt: Record<string, string> = {
  beam: 'log', sawn: 'beam', merlon: 'panel', link: 'fasten', ring: 'fasten', entry: 'footman',
};
export const workshopWoodcut = (tool: string) => workshopArt[tool] ?? tool;
/** Workshop tools and construction presets without a standalone piece kind. */
const guideTools = new Set(['watchtower', 'platform', 'hoarding', 'arch', 'timberWall', 'woodCrenels', 'stoneCrenels', 'rope', 'trip', 'plate', 'lever', 'contact', 'signal', 'bow', 'slide', 'cart', 'pitch', 'water', 'alarm', 'wire', 'chain', 'pulley', 'spikes', 'bear', 'dog']);
export function subjectPicture(kind: string) {
  if (isKind(kind)) return buildPicture(kind);
  return unitPortrait(kind) ?? portrait(kind) ?? (CUTS.includes(kind) ? woodcut(kind) : null);
}

/** The picture of a page in the field guide: always a woodcut on cream, so that the pages look like one book. */
export function guidePicture(id: string) {
  // A ladder and its carrier are separate guide entries.
  if (CUTS.includes(id)) return woodcut(id);
  if (guideTools.has(id)) return buildPicture(id);
  return subjectPicture(id === 'ladderman' ? 'ladder' : id);
}
