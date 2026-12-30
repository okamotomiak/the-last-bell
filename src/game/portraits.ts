// Woodcut portraits of the raiders, for the wave list and the card that introduces each new one.
import { isKind } from '../sim/model.ts';
import { fittings } from '../sim/fittings.ts';
import { FIGHTERS } from '../sim/roster.ts';
import type { Army } from '../sim/armies.ts';
import type { Style } from '../sim/commander.ts';
import type { RaiderType } from '../sim/model.ts';
// Commanders can be off the field. Their likeness follows the army and tactics, independent of which troops spawn.
export const commanderPortrait = (army: Exclude<Army, 'zombies'>, style: Style) => `/ui/commanders/${army}-${style}.webp`;

export const PORTRAITS: RaiderType[] = ['warg', 'zombie', 'orc', 'orcbow', 'troll', 'golem', 'dornak', 'zombear', 'footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'blackKnight', 'crew', 'torch', 'sapper', 'stealthGrappler', 'mountedArcher', 'batSwarm', 'powderGoblin', 'siegeGiant', 'necromancer', 'harpy', 'wyvern', 'reliefCavalry', 'giantEagle'];
export const portrait = (type: string) => ((PORTRAITS as string[]).includes(type) ? `/ui/raiders/${type}.webp` : null);
// Small portraits share the same crop across the dock, guide and inspectors.
const toolbarUnits = new Set<string>([...FIGHTERS, 'reliefCavalry', 'giantEagle']);
export const unitPortrait = (type: string) => toolbarUnits.has(type) ? `/ui/units/${type}.webp` : null;
// The build dock and recent tools share one woodcut per placeable kind.
const vesselIcon = (kind: string) => ['powderKeg','brazier','smokePot'].includes(kind) ? '/ui/icons/shop-' + kind + '.webp' : null;
export const fittingPicture = (kind: string) => '/ui/icons/shop-' + kind + '.webp';
export const buildPicture = (kind: string) => vesselIcon(kind) ?? unitPortrait(kind) ?? `/ui/build/${kind}.webp`;
// Designer names predate the split between a round log and a sawn beam.
// Keep the saved tool keys intact and translate at the artwork boundary.
const workshopArt: Record<string, string> = {
  beam: 'log', sawn: 'beam', merlon: 'panel', link: 'fasten', ring: 'fasten', entry: 'footman',
};
export const workshopWoodcut = (tool: string) => workshopArt[tool] ?? tool;
// Painted build icons, one per piece and defender; anything missing falls back to the rendered thumbnail.
export const ICONS = ['moat', 'rope', 'plans', 'swing', 'grate', 'chute', 'pulley', 'tree', 'swing-stone', 'swing-deck', 'post', 'beam', 'timberWall', 'stone', 'block', 'arch', 'roof', 'hoarding', 'platform', 'wedge', 'watchtower', 'brace', 'plank', 'steps', 'stairs', 'gate', 'bridge', 'merlon', 'woodCrenels', 'stoneCrenels', 'ballista', 'mangonel', 'volley', 'rocks', 'caltrops', 'pit', 'snare', 'oil', 'logroll', 'sand', 'archer', 'guard', 'mason', 'pikeman', 'griffinKnight'];
export const painted = (t: string) => (ICONS.includes(t) ? `/ui/icons/${t}.webp` : null);
/** Woodcuts of the field guide's own, for what has none in ui/build or ui/units. scripts/guide-woodcuts.mjs makes them. */
export const CUTS = ['mortar', 'hinge', 'ring', 'smokePot', 'brazier', 'powderKeg', 'villager', 'warhorse', 'bayHorse', 'catapult', 'trebuchet', 'bolt', 'raidVolley', 'ram', 'tower', 'bastion', 'ladder', 'wounds', 'morale', 'tiring', 'formations', 'promotions'];
/** Pages whose woodcut in ui/build has another name, or stands for something that is not a piece one can place. */
const WOODCUTS: Record<string, string> = { ...Object.fromEntries(['watchtower', 'platform', 'hoarding', 'arch', 'timberWall', 'woodCrenels', 'stoneCrenels', 'rope', 'trip', 'plate', 'lever', 'contact', 'signal', 'bow', 'slide', 'cart', 'pitch', 'water', 'alarm', 'wire', 'chain', 'pulley', 'spikes', 'bear', 'dog'].map((k) => [k, k])), tackle: 'lift', iron: 'joint' };
export function subjectPicture(kind: string) {
  if (kind === 'catapult') return '/ui/guide/catapult.webp';
  return isKind(kind) ? buildPicture(kind) : unitPortrait(kind) ?? portrait(kind);
}

/** The picture of a page in the field guide: always a woodcut on cream, so that the pages look like one book. */
export function guidePicture(id: string) {
  // A ladder and its carrier are separate guide entries.
  if (CUTS.includes(id)) return `/ui/guide/${id}.webp`;
  if (WOODCUTS[id]) return `/ui/build/${WOODCUTS[id]}.webp`;
  return subjectPicture(id === 'ladderman' ? 'ladder' : id === 'griffin' ? 'griffinKnight' : id);
}
